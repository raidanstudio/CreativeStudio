import { Hono } from "hono";
import { evaluatePlan, QUOTA_STOP_PERCENT, QUOTA_WARNING_PERCENT } from "@raidan/policy";
import { parsePlanDescriptor } from "./parse.ts";

export type Env = {
  BILLING_POLICY?: string;
  /** Which deployment this is: "production" or "development". Reported by /healthz. */
  DEPLOYMENT_ENV?: string;
  ALLOW_PAID_SERVICES?: string;
  ALLOW_USAGE_OVERAGE?: string;
  ALLOW_PAID_AI_APIS?: string;
  ALLOW_PLAN_UPGRADES?: string;
};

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

/** Truthy in any spelling an operator might use: "true", "1", "yes", "on". */
function isEnabled(value: string | undefined): boolean {
  if (typeof value !== "string") return false;
  return ["true", "1", "yes", "on"].includes(value.trim().toLowerCase());
}

/**
 * JSON response with an explicit media type. Hono's `c.json` omits `charset`,
 * and every response here is UTF-8 regardless of content.
 */
function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export const app = new Hono<{ Bindings: Env }>();

app.use("*", async (c, next) => {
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
  const contentType = (c.req.header("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return jsonResponse(
      { code: "UNSUPPORTED_MEDIA_TYPE", errors: ["content-type: expected application/json"] },
      415
    );
  }

  const declaredLength = Number(c.req.header("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return jsonResponse(
      { code: "PAYLOAD_TOO_LARGE", errors: [`body: max ${MAX_BODY_BYTES} bytes`] },
      413
    );
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return jsonResponse({ code: "INVALID_REQUEST", errors: ["body: must be valid JSON"] }, 400);
  }

  const parsed = parsePlanDescriptor(body);
  if (!parsed.ok) {
    return jsonResponse({ code: "INVALID_REQUEST", errors: parsed.errors }, 400);
  }

  return jsonResponse(evaluatePlan(parsed.value), 200);
});

// A known path with the wrong method is a 405, not a 404: a client debugging
// with GET must be told the endpoint exists.
for (const path of ["/healthz", "/api/v1/policy/budget", "/api/v1/policy/evaluate"]) {
  app.all(path, (c) => jsonResponse({ code: "METHOD_NOT_ALLOWED", method: c.req.method }, 405));
}

app.notFound(() => jsonResponse({ code: "NOT_FOUND" }, 404));
