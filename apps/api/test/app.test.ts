import { describe, expect, it } from "vitest";
import { app } from "../src/app.ts";

const compliantBody = {
  provider: "cloudflare",
  plan: "workers-free",
  monthlyCostUsd: 0,
  recurringFree: true,
  trialCreditDependent: false,
  paymentMethodRequired: false,
  overageBillable: false
};

const evaluate = (body: unknown) =>
  app.request("/api/v1/policy/evaluate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body)
  });

describe("api", () => {
  it("reports health with the billing policy", async () => {
    const response = await app.request("/healthz");

    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe("ok");
    expect(body.service).toBe("raidanstudio-api");
    expect(body.billingPolicy).toBe("free_only");
  });

  it("publishes the quota thresholds", async () => {
    const response = await app.request("/api/v1/policy/budget");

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

  it("refuses to serve when the environment allows paid services", async () => {
    const response = await app.request("/healthz", {}, { ALLOW_PAID_SERVICES: "true" });

    expect(response.status).toBe(503);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
  });

  it("refuses to serve when the billing policy is not free_only", async () => {
    const response = await app.request("/api/v1/policy/budget", {}, { BILLING_POLICY: "standard" });

    expect(response.status).toBe(503);
  });
});
