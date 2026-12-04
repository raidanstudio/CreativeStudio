import { Hono, type Context } from "hono";
import { createMiddleware } from "hono/factory";
import { evaluatePlan, QUOTA_STOP_PERCENT, QUOTA_WARNING_PERCENT } from "@raidan/policy";
import {
  missingScopes,
  verifyJwt,
  InMemoryReplayGuard,
  type Actor,
  type AuthFailureCode
} from "@raidan/auth";
import {
  createRegistry,
  routeTask,
  validateA2AEnvelope,
  type AgentDescriptor
} from "@raidan/agents";
import { FixedWindowLimiter } from "@raidan/resilience";
import { createAuditRecord, type AuditOutcome, type AuditRecord } from "@raidan/domain";
import { parsePlanDescriptor } from "./parse.ts";
import { isAuthConfigured, readAuthConfig, toVerifyOptions } from "./auth-config.ts";
import { consoleAuditSink, type AuditSink } from "./audit.ts";
import { handleMcp } from "./mcp.ts";
import type { ProjectStore } from "./store.ts";

export type Env = {
  BILLING_POLICY?: string;
  /** Which deployment this is: "production" or "development". Reported by /healthz. */
  DEPLOYMENT_ENV?: string;
  ALLOW_PAID_SERVICES?: string;
  ALLOW_USAGE_OVERAGE?: string;
  ALLOW_PAID_AI_APIS?: string;
  ALLOW_PLAN_UPGRADES?: string;
  /** Exact `iss` a token must carry. */
  AUTH_ISSUER?: string;
  /** Audience a token must be addressed to, for example "authenticated". */
  AUTH_AUDIENCE?: string;
  /** HS256 secret. A Worker secret, never a file value. */
  AUTH_SECRET?: string;
  /** Asymmetric verification keys as a JSON JWK set, when the issuer uses them. */
  AUTH_JWKS?: string;
  /** Requests per minute per caller. Defaults to 60. */
  RATE_LIMIT_PER_MINUTE?: string;
  /** Reported free-tier usage, 0-100. Drives the warn and stop gates. */
  QUOTA_USAGE_PERCENT?: string;
};

type AuthState = {
  actor: Actor | null;
  failure: AuthFailureCode | "TOKEN_REPLAYED" | "AUTH_NOT_CONFIGURED" | null;
};

type ApiVariables = { auth: AuthState; correlationId: string };

export type ApiEnv = { Bindings: Env; Variables: ApiVariables };

/** The only billing policy this service may run under. */
const REQUIRED_BILLING_POLICY = "free_only";

/** Every flag that, when enabled, means the runtime permits spend. */
const PAID_FLAGS = [
  "ALLOW_PAID_SERVICES",
  "ALLOW_USAGE_OVERAGE",
  "ALLOW_PAID_AI_APIS",
  "ALLOW_PLAN_UPGRADES"
] as const;

const MAX_BODY_BYTES = 64 * 1024;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 60;
const RATE_LIMIT_WINDOW_MS = 60_000;

/** Routes that require a verified caller. Public routes are named explicitly below. */
const PROTECTED_PREFIXES = ["/api/v1/agents", "/mcp", "/a2a"] as const;

/**
 * The registry this deployment can honestly route to.
 *
 * `human-operator` is a real target: approval is a step in the pipeline. The
 * local DCC bridge is declared but `disabled`, because nothing is connected to
 * it until Phase 6. No paid agent is listed: a paid target would only ever be
 * refused, so advertising it would be a lie with extra steps.
 */
const DEFAULT_AGENTS: readonly AgentDescriptor[] = [
  {
    id: "human-operator",
    name: "Human operator",
    kind: "human",
    status: "active",
    costModel: "free_only",
    capabilities: ["workflow.approve", "writing.review", "visuals.review"]
  },
  {
    id: "local-dcc-bridge",
    name: "Local DCC bridge",
    kind: "local",
    status: "disabled",
    costModel: "free_only",
    capabilities: ["image.render", "video.render", "audio.render"]
  }
];

export type AppOptions = {
  agents?: readonly AgentDescriptor[];
  limiter?: FixedWindowLimiter;
  audit?: AuditSink;
  store?: ProjectStore | null;
  now?: () => number;
};

/** Truthy in any spelling an operator might use: "true", "1", "yes", "on". */
function isEnabled(value: string | undefined): boolean {
  if (typeof value !== "string") return false;
  return ["true", "1", "yes", "on"].includes(value.trim().toLowerCase());
}

/**
 * JSON response with an explicit media type. Hono's `c.json` omits `charset`,
 * and every response here is UTF-8 regardless of content.
 */
function jsonResponse(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function isProtectedPath(path: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

/** Reads a percentage, clamped to 0-100. An unreadable value is 0, never "unlimited". */
function readPercent(raw: string | undefined): number {
  if (typeof raw !== "string" || raw.trim() === "") return 0;
  const value = Number(raw);
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function readLimit(raw: string | undefined): number {
  if (typeof raw !== "string" || raw.trim() === "") return DEFAULT_RATE_LIMIT_PER_MINUTE;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return DEFAULT_RATE_LIMIT_PER_MINUTE;
  return value;
}

/** Best-effort caller identity before authentication: the edge's client IP. */
function clientKey(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "anonymous"
  );
}

async function resolveAuth(
  env: Env | undefined,
  authorization: string | undefined,
  replay: InMemoryReplayGuard,
  now: number
): Promise<AuthState> {
  if (typeof authorization !== "string" || authorization.trim() === "") {
    return { actor: null, failure: null };
  }

  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  const token = match?.[1];
  if (token === undefined) return { actor: null, failure: "MALFORMED_TOKEN" };

  const config = await readAuthConfig(env);
  if (!config.ok) return { actor: null, failure: "AUTH_NOT_CONFIGURED" };

  const result = await verifyJwt(token, toVerifyOptions(config.config, now));
  if (!result.ok) return { actor: null, failure: result.code };

  if (
    result.actor.tokenId !== null &&
    !replay.claim(result.actor.tokenId, result.actor.expiresAt, now)
  ) {
    return { actor: null, failure: "TOKEN_REPLAYED" };
  }

  return { actor: result.actor, failure: null };
}

type ReadJsonResult = { ok: true; value: unknown } | { ok: false; response: Response };

export function createApp(options: AppOptions = {}) {
  const validated = createRegistry(options.agents ?? DEFAULT_AGENTS);
  if (!validated.ok) {
    throw new Error(`createApp: invalid agent registry — ${validated.errors.join("; ")}`);
  }
  const agents = validated.agents;

  const audit: AuditSink = options.audit ?? consoleAuditSink;
  const store: ProjectStore | null = options.store ?? null;
  const now = options.now ?? Date.now;
  const replay = new InMemoryReplayGuard();
  const limiters = new Map<number, FixedWindowLimiter>();

  const limiterFor = (limit: number): FixedWindowLimiter => {
    if (options.limiter !== undefined) return options.limiter;
    let limiter = limiters.get(limit);
    if (limiter === undefined) {
      limiter = new FixedWindowLimiter({ limit, windowMs: RATE_LIMIT_WINDOW_MS });
      limiters.set(limit, limiter);
    }
    return limiter;
  };

  const app = new Hono<ApiEnv>();

  app.use("*", async (c, next) => {
    // Readiness answers even when the runtime is misconfigured: a probe that is
    // blocked by the gate cannot tell an operator why the runtime is unusable.
    if (c.req.path === "/readyz") {
      await next();
      return;
    }

    // Fail closed: an absent BILLING_POLICY is not a declaration of zero-cost
    // operation, it is a missing declaration. Only the exact value passes.
    const violations: string[] = [];
    if (c.env?.BILLING_POLICY !== REQUIRED_BILLING_POLICY) violations.push("BILLING_POLICY");
    for (const flag of PAID_FLAGS) {
      if (isEnabled(c.env?.[flag])) violations.push(flag);
    }

    if (violations.length > 0) {
      return jsonResponse(
        {
          code: "BLOCKED_BY_ZERO_COST_POLICY",
          message: "Runtime is not configured for zero-cost operation.",
          billingPolicy: c.env?.BILLING_POLICY ?? null,
          violations
        },
        503
      );
    }

    await next();
  });

  app.use("*", async (c, next) => {
    const path = c.req.path;
    if (path === "/healthz" || path === "/readyz") {
      await next();
      return;
    }

    const correlationId = c.req.header("cf-ray") ?? crypto.randomUUID();
    c.set("correlationId", correlationId);

    const protectedPath = isProtectedPath(path);
    const limitedPath = protectedPath || path.startsWith("/api/v1/policy");
    const percent = readPercent(c.env?.QUOTA_USAGE_PERCENT);
    const mutating = c.req.method !== "GET" && c.req.method !== "HEAD";

    if (protectedPath && mutating && percent >= QUOTA_STOP_PERCENT) {
      return jsonResponse(
        { code: "QUOTA_STOP", percent, stopPercent: QUOTA_STOP_PERCENT },
        503
      );
    }

    const auth = await resolveAuth(c.env, c.req.header("authorization"), replay, now());
    c.set("auth", auth);

    let decision: ReturnType<FixedWindowLimiter["check"]> | null = null;
    if (limitedPath) {
      const limit = readLimit(c.env?.RATE_LIMIT_PER_MINUTE);
      const key = auth.actor?.subject ?? clientKey(c.req.raw.headers);
      decision = limiterFor(limit).check(key, now());
      if (!decision.allowed) {
        return jsonResponse(
          { code: "RATE_LIMITED", retryAfterSeconds: decision.retryAfterSeconds },
          429,
          {
            "Retry-After": String(decision.retryAfterSeconds),
            "X-RateLimit-Limit": String(decision.limit),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": String(Math.ceil(decision.resetAt / 1000))
          }
        );
      }
    }

    await next();

    if (decision !== null) {
      c.header("X-RateLimit-Limit", String(decision.limit));
      c.header("X-RateLimit-Remaining", String(decision.remaining));
      c.header("X-RateLimit-Reset", String(Math.ceil(decision.resetAt / 1000)));
    }
    if (protectedPath && percent >= QUOTA_WARNING_PERCENT && percent < QUOTA_STOP_PERCENT) {
      c.header("X-Quota-Level", "warn");
    }
    c.header("X-Correlation-Id", correlationId);
  });

  // Audits every protected request exactly once, including the ones a guard
  // refuses: a denial that leaves no record is the interesting one.
  app.use(
    "*",
    createMiddleware<ApiEnv>(async (c, next) => {
      if (!isProtectedPath(c.req.path)) {
        await next();
        return;
      }

      let outcome: AuditOutcome = "allowed";
      try {
        await next();
        const status = c.res.status;
        if (status === 401 || status === 403) outcome = "denied";
        else if (status >= 400) outcome = "error";
      } catch (error) {
        outcome = "error";
        throw error;
      } finally {
        const state = c.get("auth");
        const record: AuditRecord = createAuditRecord({
          actorId: state?.actor?.subject ?? null,
          tenantId: state?.actor?.tenantId ?? null,
          action: `${c.req.method} ${c.req.path}`,
          outcome,
          targetKind: "http",
          targetId: c.req.path,
          correlationId: c.get("correlationId") ?? "unavailable",
          detail: {
            status: c.res.status,
            authFailure: state?.failure ?? null
          },
          now: now()
        });
        audit.record(record);
      }
    })
  );

  /** Requires a verified caller carrying every listed scope. */
  const protect = (scopes: readonly string[]) =>
    createMiddleware<ApiEnv>(async (c, next) => {
      const state = c.get("auth");
      if (state?.failure === "AUTH_NOT_CONFIGURED") {
        return jsonResponse(
          {
            code: "AUTH_NOT_CONFIGURED",
            message: "Token verification is not configured for this deployment."
          },
          503
        );
      }
      if (state?.failure != null) {
        return jsonResponse({ code: "UNAUTHENTICATED", reason: state.failure }, 401);
      }
      if (state?.actor == null) {
        return jsonResponse({ code: "UNAUTHENTICATED", reason: "MISSING_TOKEN" }, 401);
      }
      const missing = missingScopes(state.actor, scopes);
      if (missing.length > 0) {
        return jsonResponse({ code: "SCOPE_REQUIRED", scopes: missing }, 403);
      }
      await next();
    });

  const readJson = async (c: Context<ApiEnv>): Promise<ReadJsonResult> => {
    const contentType = (c.req.header("content-type") ?? "").toLowerCase();
    if (!contentType.includes("application/json")) {
      return {
        ok: false,
        response: jsonResponse(
          { code: "UNSUPPORTED_MEDIA_TYPE", errors: ["content-type: expected application/json"] },
          415
        )
      };
    }

    const declaredLength = Number(c.req.header("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return {
        ok: false,
        response: jsonResponse(
          { code: "PAYLOAD_TOO_LARGE", errors: [`body: max ${MAX_BODY_BYTES} bytes`] },
          413
        )
      };
    }

    try {
      return { ok: true, value: await c.req.json() };
    } catch {
      return {
        ok: false,
        response: jsonResponse({ code: "INVALID_REQUEST", errors: ["body: must be valid JSON"] }, 400)
      };
    }
  };

  app.get("/healthz", (c) =>
    jsonResponse(
      {
        status: "ok",
        service: "raidanstudio-api",
        billingPolicy: c.env?.BILLING_POLICY,
        // Identity, not decoration: the deploy pipeline requires this to match the
        // environment it just deployed, so a health check cannot be satisfied by a
        // different Worker that happens to answer the same shape.
        environment: c.env?.DEPLOYMENT_ENV ?? null
      },
      200
    )
  );

  app.get("/readyz", (c) => {
    const policyOk =
      c.env?.BILLING_POLICY === REQUIRED_BILLING_POLICY &&
      PAID_FLAGS.every((flag) => !isEnabled(c.env?.[flag]));

    const checks = {
      policy: policyOk ? "ok" : "fail",
      auth: isAuthConfigured(c.env) ? "ok" : "fail",
      registry: agents.length > 0 ? "ok" : "fail",
      store: store === null ? "not_configured" : "ok"
    };

    // Read endpoints work without a store; write tools report their own 503.
    // Auth is different: without it every protected route rejects, so a green
    // probe would be a lie.
    const ready = checks.policy === "ok" && checks.auth === "ok" && checks.registry === "ok";
    return jsonResponse({ status: ready ? "ready" : "not_ready", checks }, ready ? 200 : 503);
  });

  app.get("/api/v1/policy/budget", () =>
    jsonResponse(
      {
        policy: "free_only",
        warnPercent: QUOTA_WARNING_PERCENT,
        stopPercent: QUOTA_STOP_PERCENT
      },
      200
    )
  );

  app.post("/api/v1/policy/evaluate", async (c) => {
    const body = await readJson(c);
    if (!body.ok) return body.response;

    const parsed = parsePlanDescriptor(body.value);
    if (!parsed.ok) {
      return jsonResponse({ code: "INVALID_REQUEST", errors: parsed.errors }, 400);
    }

    return jsonResponse(evaluatePlan(parsed.value), 200);
  });

  app.get("/api/v1/agents", protect(["agents:read"]), () => jsonResponse({ agents }, 200));

  app.post("/api/v1/agents/route", protect(["agents:route"]), async (c) => {
    const body = await readJson(c);
    if (!body.ok) return body.response;

    const value = body.value;
    const capability =
      typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>).capability
        : undefined;

    if (typeof capability !== "string" || capability.trim() === "") {
      return jsonResponse(
        { code: "INVALID_REQUEST", errors: ["capability: expected a non-empty string"] },
        400
      );
    }

    const routed = routeTask(agents, { capability });
    if (!routed.ok) {
      return jsonResponse({ code: "NO_CAPABLE_AGENT", reason: routed.reason }, 409);
    }

    return jsonResponse({ routed: true, agent: routed.agent }, 200);
  });

  app.post("/mcp", protect(["mcp:read"]), async (c) => {
    const state = c.get("auth");
    if (state?.actor == null) {
      // Unreachable: `protect` already refused. Kept so the type is honest.
      return jsonResponse({ code: "UNAUTHENTICATED", reason: "MISSING_TOKEN" }, 401);
    }

    const body = await readJson(c);
    if (!body.ok) return body.response;

    const response = await handleMcp(body.value, {
      actor: state.actor,
      agents,
      store
    });
    return jsonResponse(response, 200);
  });

  app.post("/a2a/tasks", protect(["a2a:invoke"]), async (c) => {
    const body = await readJson(c);
    if (!body.ok) return body.response;

    const envelope = validateA2AEnvelope(body.value, agents);
    if (!envelope.ok) {
      const status = envelope.reason === "PAYLOAD_TOO_LARGE" ? 413 : 422;
      return jsonResponse({ code: "A2A_TASK_REJECTED", reason: envelope.reason }, status);
    }

    // Acceptance only. Execution belongs to a phase with a real provider; this
    // endpoint records the decision and hands back the correlation id.
    return jsonResponse(
      {
        accepted: true,
        taskId: envelope.taskId,
        agentId: envelope.agent.id,
        correlationId: c.get("correlationId")
      },
      202
    );
  });

  // A known path with the wrong method is a 405, not a 404: a client debugging
  // with GET must be told the endpoint exists.
  for (const path of [
    "/healthz",
    "/readyz",
    "/api/v1/policy/budget",
    "/api/v1/policy/evaluate",
    "/api/v1/agents",
    "/api/v1/agents/route",
    "/mcp",
    "/a2a/tasks"
  ]) {
    app.all(path, (c) => jsonResponse({ code: "METHOD_NOT_ALLOWED", method: c.req.method }, 405));
  }

  app.notFound(() => jsonResponse({ code: "NOT_FOUND" }, 404));

  return app;
}

export const app = createApp();
