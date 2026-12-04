import { describe, expect, it } from "vitest";
import { FixedWindowLimiter } from "@raidan/resilience";
import { createApp } from "../src/app.ts";
import { createMemoryAuditSink } from "../src/audit.ts";
import { authEnv, bearer, mintToken, testApp, TEST_NOW } from "./token.ts";

const FREE_ONLY = { BILLING_POLICY: "free_only" };

const getAgents = (app: ReturnType<typeof createApp>, token?: string, env = authEnv()) =>
  app.request("/api/v1/agents", { headers: token === undefined ? {} : bearer(token) }, env);

describe("authentication", () => {
  it("refuses a protected route without a bearer token", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const response = await getAgents(app);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      code: "UNAUTHENTICATED",
      reason: "MISSING_TOKEN"
    });
  });

  it("refuses a token from another issuer and names the reason", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { iss: "https://attacker.example" } });

    const response = await getAgents(app, token);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      code: "UNAUTHENTICATED",
      reason: "WRONG_ISSUER"
    });
  });

  it("refuses an expired token", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { exp: TEST_NOW / 1000 - 600 } });

    const response = await getAgents(app, token);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      code: "UNAUTHENTICATED",
      reason: "TOKEN_EXPIRED"
    });
  });

  it("refuses a valid token that lacks the required scope, naming it", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "studio:read" } });

    const response = await getAgents(app, token);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: "SCOPE_REQUIRED", scopes: ["agents:read"] });
  });

  it("answers a token it cannot verify at all with 503 AUTH_NOT_CONFIGURED", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken();

    const response = await getAgents(app, token, FREE_ONLY);

    expect(response.status).toBe(503);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.code).toBe("AUTH_NOT_CONFIGURED");
  });

  it("refuses a replayed token id", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "agents:read", jti: "jti-1" } });

    expect((await getAgents(app, token)).status).toBe(200);

    const replay = await getAgents(app, token);

    expect(replay.status).toBe(401);
    expect(await replay.json()).toEqual({
      code: "UNAUTHENTICATED",
      reason: "TOKEN_REPLAYED"
    });
  });

  it("accepts a token that carries the scope", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "agents:read" } });

    const response = await getAgents(app, token);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { agents: unknown[] };
    expect(Array.isArray(body.agents)).toBe(true);
    expect(body.agents.length).toBeGreaterThan(0);
  });
});

describe("quota gate", () => {
  it("refuses a mutating route at the stop threshold while a read still succeeds", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "agents:read agents:route" } });
    const env = authEnv({ QUOTA_USAGE_PERCENT: "90" });

    const read = await getAgents(app, token, env);
    const write = await app.request(
      "/api/v1/agents/route",
      {
        method: "POST",
        headers: { ...bearer(token), "content-type": "application/json" },
        body: JSON.stringify({ capability: "workflow.approve" })
      },
      env
    );

    expect(read.status).toBe(200);
    expect(write.status).toBe(503);
    expect(((await write.json()) as Record<string, unknown>).code).toBe("QUOTA_STOP");
  });

  it("marks a response at the warning threshold", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "agents:read" } });

    const response = await getAgents(app, token, authEnv({ QUOTA_USAGE_PERCENT: "75" }));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-quota-level")).toBe("warn");
  });

  it("does not mark a response below the warning threshold", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "agents:read" } });

    const response = await getAgents(app, token, authEnv({ QUOTA_USAGE_PERCENT: "10" }));

    expect(response.headers.get("x-quota-level")).toBeNull();
  });
});

describe("rate limiting", () => {
  it("refuses past the limit with Retry-After and rate headers", async () => {
    const app = testApp({
      now: () => TEST_NOW,
      limiter: new FixedWindowLimiter({ limit: 1, windowMs: 60_000 })
    });
    const token = await mintToken({ claims: { scope: "agents:read" } });

    expect((await getAgents(app, token)).status).toBe(200);

    const refused = await getAgents(app, token);

    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect(refused.headers.get("x-ratelimit-limit")).toBe("1");
    expect(((await refused.json()) as Record<string, unknown>).code).toBe("RATE_LIMITED");
  });

  it("reports the remaining budget on an allowed response", async () => {
    const app = testApp({ now: () => TEST_NOW });
    const token = await mintToken({ claims: { scope: "agents:read" } });

    const response = await getAgents(app, token, authEnv({ RATE_LIMIT_PER_MINUTE: "10" }));

    expect(response.headers.get("x-ratelimit-limit")).toBe("10");
    expect(response.headers.get("x-ratelimit-remaining")).toBe("9");
  });
});

describe("audit", () => {
  it("records an allowed request and a denial once each", async () => {
    const sink = createMemoryAuditSink();
    const app = testApp({ now: () => TEST_NOW, audit: sink });
    const allowed = await mintToken({ claims: { scope: "agents:read" } });
    const denied = await mintToken({ claims: { scope: "studio:read" } });

    await getAgents(app, allowed);
    await getAgents(app, denied);

    expect(sink.events).toHaveLength(2);
    expect(sink.events[0]?.outcome).toBe("allowed");
    expect(sink.events[1]?.outcome).toBe("denied");
    expect(sink.events[1]?.detail.authFailure).toBeNull();
  });

  it("never records the authorization header", async () => {
    const sink = createMemoryAuditSink();
    const app = testApp({ now: () => TEST_NOW, audit: sink });
    const token = await mintToken({ claims: { scope: "agents:read" } });

    await getAgents(app, token);

    const serialized = JSON.stringify(sink.events);
    expect(serialized).not.toContain(token);
    expect(serialized).not.toContain("authorization");
  });

  it("records a request that failed before reaching a handler", async () => {
    const sink = createMemoryAuditSink();
    const app = testApp({ now: () => TEST_NOW, audit: sink });

    await getAgents(app);

    expect(sink.events).toHaveLength(1);
    expect(sink.events[0]?.outcome).toBe("denied");
    expect(sink.events[0]?.actorId).toBeNull();
  });
});
