import { describe, expect, it } from "vitest";
import { app, type Env } from "../src/app.ts";
import { authEnv } from "./token.ts";

const FREE_ONLY: Env = { BILLING_POLICY: "free_only" };

const compliantBody = {
  provider: "cloudflare",
  plan: "workers-free",
  monthlyCostUsd: 0,
  recurringFree: true,
  trialCreditDependent: false,
  paymentMethodRequired: false,
  overageBillable: false,
  meteredBilling: false
};

const request = (path: string, init: RequestInit = {}, env: Env = FREE_ONLY) =>
  app.request(path, init, env);

const evaluate = (body: unknown, env: Env = FREE_ONLY) =>
  request(
    "/api/v1/policy/evaluate",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body)
    },
    env
  );

describe("api", () => {
  it("reports health with the billing policy", async () => {
    const response = await request("/healthz");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("charset=utf-8");
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.service).toBe("raidanstudio-api");
    expect(body.billingPolicy).toBe("free_only");
    // Undeclared: this is not a deployed environment, so the health check can
    // never accept it as one.
    expect(body.environment).toBeNull();
  });

  it("identifies the deployment in the health payload", async () => {
    const response = await request("/healthz", {}, {
      BILLING_POLICY: "free_only",
      DEPLOYMENT_ENV: "production"
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.environment).toBe("production");
  });

  it("publishes the quota thresholds", async () => {
    const response = await request("/api/v1/policy/budget");

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.warnPercent).toBe(70);
    expect(body.stopPercent).toBe(85);
  });

  it("evaluates a compliant offer", async () => {
    const response = await evaluate(compliantBody);

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.allowed).toBe(true);
    expect(body.code).toBe("ALLOWED");
  });

  it("rejects an offer with billable overage", async () => {
    const response = await evaluate({ ...compliantBody, overageBillable: true });

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.allowed).toBe(false);
    expect(body.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
    expect(body.reasons).toEqual(["BILLABLE_OVERAGE"]);
  });

  it("rejects metered per-token billing", async () => {
    const response = await evaluate({ ...compliantBody, meteredBilling: true });

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.allowed).toBe(false);
    expect(body.reasons).toEqual(["METERED_BILLING"]);
  });

  it("rejects malformed JSON with 400 and does not throw", async () => {
    const response = await evaluate("{");

    expect(response.status).toBe(400);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.code).toBe("INVALID_REQUEST");
  });

  it("rejects a body missing the provider and names the field", async () => {
    const { provider, ...withoutProvider } = compliantBody;
    void provider;

    const response = await evaluate(withoutProvider);

    expect(response.status).toBe(400);
    const body = (await response.json()) as Record<string, unknown>;
    expect(String(body.errors)).toContain("provider");
  });

  it("rejects a body missing meteredBilling instead of assuming it is safe", async () => {
    const { meteredBilling, ...withoutMetered } = compliantBody;
    void meteredBilling;

    const response = await evaluate(withoutMetered);

    expect(response.status).toBe(400);
    const body = (await response.json()) as Record<string, unknown>;
    expect(String(body.errors)).toContain("meteredBilling");
  });

  it("rejects unknown fields instead of silently dropping them", async () => {
    const response = await evaluate({ ...compliantBody, usage_percent: 99 });

    expect(response.status).toBe(400);
    const body = (await response.json()) as Record<string, unknown>;
    expect(String(body.errors)).toContain("usage_percent");
  });

  it("rejects a non-JSON content type with 415", async () => {
    const response = await request("/api/v1/policy/evaluate", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify(compliantBody)
    });

    expect(response.status).toBe(415);
  });

  it("answers 405, not 404, for a known path with the wrong method", async () => {
    const response = await request("/api/v1/policy/evaluate");

    expect(response.status).toBe(405);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.code).toBe("METHOD_NOT_ALLOWED");
  });

  it("rejects an oversized declared body with 413", async () => {
    const response = await request(
      "/api/v1/policy/evaluate",
      {
        method: "POST",
        headers: { "content-type": "application/json", "content-length": "70000" },
        body: JSON.stringify({ ...compliantBody, plan: "x".repeat(70000) })
      }
    );

    expect(response.status).toBe(413);
  });

  it("refuses to serve when BILLING_POLICY is unset", async () => {
    for (const env of [{}, { BILLING_POLICY: "" }] as Env[]) {
      const response = await request("/healthz", {}, env);

      expect(response.status).toBe(503);
      const body = (await response.json()) as Record<string, unknown>;
      expect(body.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
      expect(body.violations).toContain("BILLING_POLICY");
    }
  });

  it("refuses to serve when the billing policy is not free_only", async () => {
    const response = await request("/healthz", {}, { BILLING_POLICY: "standard" });

    expect(response.status).toBe(503);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.billingPolicy).toBe("standard");
    expect(body.violations).toEqual(["BILLING_POLICY"]);
  });

  it("refuses to serve when any paid flag is enabled in any spelling", async () => {
    const environments: Env[] = [
      { BILLING_POLICY: "free_only", ALLOW_PAID_SERVICES: "true" },
      { BILLING_POLICY: "free_only", ALLOW_PAID_SERVICES: "True" },
      { BILLING_POLICY: "free_only", ALLOW_USAGE_OVERAGE: "1" },
      { BILLING_POLICY: "free_only", ALLOW_PAID_AI_APIS: "yes" },
      { BILLING_POLICY: "free_only", ALLOW_PLAN_UPGRADES: "on" }
    ];

    for (const env of environments) {
      for (const path of ["/healthz", "/api/v1/policy/budget"]) {
        const response = await request(path, {}, env);

        expect(response.status).toBe(503);
        const body = (await response.json()) as Record<string, unknown>;
        expect(body.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
      }
    }
  });

  it("treats an explicit false flag as disabled", async () => {
    const response = await request("/healthz", {}, {
      BILLING_POLICY: "free_only",
      ALLOW_PAID_SERVICES: "false",
      ALLOW_USAGE_OVERAGE: "false",
      ALLOW_PAID_AI_APIS: "false",
      ALLOW_PLAN_UPGRADES: "false"
    });

    expect(response.status).toBe(200);
  });
});

describe("readiness", () => {
  it("is ready when policy, auth and registry are configured", async () => {
    const response = await request("/readyz", {}, authEnv());

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe("ready");
    expect(body.checks).toEqual({
      policy: "ok",
      auth: "ok",
      registry: "ok",
      store: "not_configured"
    });
  });

  it("is not ready, and names auth, when no verification key is configured", async () => {
    const response = await request("/readyz", {}, { BILLING_POLICY: "free_only" });

    expect(response.status).toBe(503);
    const body = (await response.json()) as { status: string; checks: Record<string, string> };
    expect(body.status).toBe("not_ready");
    expect(body.checks.auth).toBe("fail");
  });

  it("is not ready when the issuer is missing", async () => {
    const env = authEnv();
    delete env.AUTH_ISSUER;

    const response = await request("/readyz", {}, env);

    expect(response.status).toBe(503);
    const body = (await response.json()) as { checks: Record<string, string> };
    expect(body.checks.auth).toBe("fail");
  });

  it("reports a failing policy check instead of being blocked by the gate", async () => {
    const response = await request("/readyz", {}, { BILLING_POLICY: "paid" });

    expect(response.status).toBe(503);
    const body = (await response.json()) as { status: string; checks: Record<string, string> };
    expect(body.checks.policy).toBe("fail");
  });

  it("stays answerable while the zero-cost gate blocks everything else", async () => {
    const env = { BILLING_POLICY: "free_only", ALLOW_PAID_SERVICES: "true" };

    const ready = await request("/readyz", {}, env);
    const health = await request("/healthz", {}, env);

    expect(ready.status).toBe(503);
    expect(health.status).toBe(503);
    const body = (await ready.json()) as { checks: Record<string, string> };
    expect(body.checks.policy).toBe("fail");
  });
});
