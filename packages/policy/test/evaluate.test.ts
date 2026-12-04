import { describe, expect, it } from "vitest";
import { evaluatePlan, type PlanDescriptor } from "../src/index.ts";

const compliant = (overrides: Partial<PlanDescriptor> = {}): PlanDescriptor => ({
  provider: "cloudflare",
  plan: "workers-free",
  monthlyCostUsd: 0,
  recurringFree: true,
  trialCreditDependent: false,
  paymentMethodRequired: false,
  overageBillable: false,
  meteredBilling: false,
  ...overrides
});

describe("evaluatePlan", () => {
  it("allows a compliant recurring-free offer", () => {
    const decision = evaluatePlan(compliant());

    expect(decision.allowed).toBe(true);
    expect(decision.code).toBe("ALLOWED");
    expect(decision.reasons).toEqual([]);
  });

  it("blocks any non-zero monthly cost with PAID_PLAN", () => {
    const decision = evaluatePlan(compliant({ monthlyCostUsd: 5 }));

    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
    expect(decision.reasons).toEqual(["PAID_PLAN"]);
  });

  it("blocks an empty plan name with MISSING_OFFER_IDENTITY", () => {
    const decision = evaluatePlan(compliant({ plan: "  " }));

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(["MISSING_OFFER_IDENTITY"]);
  });

  it("blocks an empty provider with MISSING_OFFER_IDENTITY", () => {
    const decision = evaluatePlan(compliant({ provider: "   " }));

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(["MISSING_OFFER_IDENTITY"]);
  });

  it("blocks a non-string provider without throwing", () => {
    const decision = evaluatePlan({
      ...compliant(),
      provider: 42 as unknown as string
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("MISSING_OFFER_IDENTITY");
  });

  it("blocks an offer that is not recurring free with NOT_RECURRING_FREE", () => {
    const decision = evaluatePlan(compliant({ recurringFree: false }));

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(["NOT_RECURRING_FREE"]);
  });

  it("blocks trial-credit dependency", () => {
    const decision = evaluatePlan(compliant({ trialCreditDependent: true }));

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(["TRIAL_CREDIT_DEPENDENCY"]);
  });

  it("blocks billable overage even when the plan is free", () => {
    const decision = evaluatePlan(compliant({ overageBillable: true }));

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(["BILLABLE_OVERAGE"]);
  });

  it("blocks metered per-request billing, which has no monthly price", () => {
    const decision = evaluatePlan(compliant({ meteredBilling: true }));

    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
    expect(decision.reasons).toEqual(["METERED_BILLING"]);
  });

  it("blocks at or above 85 percent usage", () => {
    for (const usagePercent of [85, 100, 240]) {
      const decision = evaluatePlan(compliant({ usagePercent }));

      expect(decision.allowed).toBe(false);
      expect(decision.reasons).toEqual(["QUOTA_STOP_THRESHOLD"]);
    }
  });

  it("warns at 70 percent without blocking", () => {
    const decision = evaluatePlan(compliant({ usagePercent: 70 }));

    expect(decision.allowed).toBe(true);
    expect(decision.reasons).toEqual(["QUOTA_WARNING_THRESHOLD"]);
  });

  it("does not warn below 70 percent", () => {
    const decision = evaluatePlan(compliant({ usagePercent: 69.9 }));

    expect(decision.allowed).toBe(true);
    expect(decision.reasons).toEqual([]);
  });

  it("warns but allows a free plan that requires a payment method", () => {
    const decision = evaluatePlan(compliant({ paymentMethodRequired: true }));

    expect(decision.allowed).toBe(true);
    expect(decision.code).toBe("ALLOWED");
    expect(decision.reasons).toEqual(["PAYMENT_METHOD_ON_FILE"]);
  });

  it("reports every violated rule in declaration order", () => {
    const decision = evaluatePlan(
      compliant({
        monthlyCostUsd: 20,
        recurringFree: false,
        trialCreditDependent: true,
        overageBillable: true,
        meteredBilling: true
      })
    );

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual([
      "PAID_PLAN",
      "NOT_RECURRING_FREE",
      "TRIAL_CREDIT_DEPENDENCY",
      "BILLABLE_OVERAGE",
      "METERED_BILLING"
    ]);
  });

  it("denies a descriptor that never states it is overage-safe", () => {
    const { overageBillable: _overage, ...incomplete } = compliant();

    const decision = evaluatePlan(incomplete);

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("BILLABLE_OVERAGE");
  });

  it("denies a descriptor that never states it is free of credits or metering", () => {
    const { trialCreditDependent: _trial, meteredBilling: _metered, ...incomplete } = compliant();

    const decision = evaluatePlan(incomplete);

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("TRIAL_CREDIT_DEPENDENCY");
    expect(decision.reasons).toContain("METERED_BILLING");
  });

  it("denies a descriptor that never states it is recurring free", () => {
    const { recurringFree: _recurring, ...incomplete } = compliant();

    const decision = evaluatePlan(incomplete);

    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("NOT_RECURRING_FREE");
  });

  it("returns a blocked decision, not a crash, for an empty descriptor", () => {
    const decision = evaluatePlan({});

    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
    expect(decision.reasons).toContain("PAID_PLAN");
    expect(decision.reasons).toContain("MISSING_OFFER_IDENTITY");
    expect(decision.reasons).toContain("NOT_RECURRING_FREE");
  });

  it("ignores a non-numeric usage measurement instead of evaluating it", () => {
    const decision = evaluatePlan({
      ...compliant(),
      usagePercent: Number.NaN
    });

    expect(decision.allowed).toBe(true);
    expect(decision.reasons).toEqual([]);
  });
});
