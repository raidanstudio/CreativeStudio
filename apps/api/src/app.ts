import { Hono } from "hono";
import { evaluatePlan, QUOTA_STOP_PERCENT, QUOTA_WARNING_PERCENT } from "@raidan/policy";
import { parsePlanDescriptor } from "./parse.ts";

export type Env = {
  BILLING_POLICY?: string;
  ALLOW_PAID_SERVICES?: string;
};

export const app = new Hono<{ Bindings: Env }>();

app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");

  const billingPolicy = c.env?.BILLING_POLICY ?? "free_only";
  const allowsPaidServices = c.env?.ALLOW_PAID_SERVICES === "true";

  if (billingPolicy !== "free_only" || allowsPaidServices) {
    return c.json(
      {
        code: "BLOCKED_BY_ZERO_COST_POLICY",
        message: "Runtime is not configured for zero-cost operation."
      },
      503
    );
  }

  await next();
});

app.get("/healthz", (c) =>
  c.json({
    status: "ok",
    service: "raidanstudio-api",
    billingPolicy: c.env?.BILLING_POLICY ?? "free_only"
  })
);

app.get("/api/v1/policy/budget", (c) =>
  c.json({
    policy: "free_only",
    warnPercent: QUOTA_WARNING_PERCENT,
    stopPercent: QUOTA_STOP_PERCENT
  })
);

app.post("/api/v1/policy/evaluate", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ code: "INVALID_REQUEST", errors: ["body: must be valid JSON"] }, 400);
  }

  const parsed = parsePlanDescriptor(body);
  if (!parsed.ok) {
    return c.json({ code: "INVALID_REQUEST", errors: parsed.errors }, 400);
  }

  return c.json(evaluatePlan(parsed.value));
});

app.notFound((c) => c.json({ code: "NOT_FOUND" }, 404));
