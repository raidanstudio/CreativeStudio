import { describe, expect, it } from "vitest";
import {
  assertZeroCost,
  checkQuota,
  ZeroCostPolicyError,
  type PlanDescriptor
} from "../src/index.ts";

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

describe("checkQuota", () => {
  it("returns ok below the warning threshold", () => {
    expect(checkQuota(0).level).toBe("ok");
    expect(checkQuota(12.5).level).toBe("ok");
  });

  it("returns warn at exactly the warning threshold", () => {
    expect(checkQuota(70)).toEqual({ level: "warn", usagePercent: 70 });
  });

  it("returns stop at exactly the stop threshold", () => {
    expect(checkQuota(85).level).toBe("stop");
  });

  it("returns stop above 100 percent", () => {
    expect(checkQuota(140).level).toBe("stop");
  });

  it("honours custom thresholds", () => {
    expect(checkQuota(50, { warnPercent: 40, stopPercent: 60 }).level).toBe("warn");
    expect(checkQuota(60, { warnPercent: 40, stopPercent: 60 }).level).toBe("stop");
  });

  it("treats a missing or invalid measurement as zero usage", () => {
    expect(checkQuota(Number.NaN).level).toBe("ok");
    expect(checkQuota(-5).level).toBe("ok");
    expect(checkQuota(Number.POSITIVE_INFINITY).level).toBe("ok");
  });
});

describe("assertZeroCost", () => {
  it("throws a ZeroCostPolicyError carrying the blocked decision", () => {
    const blocked = compliant({ overageBillable: true });

    let caught: unknown;
    try {
      assertZeroCost(blocked);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ZeroCostPolicyError);
    const policyError = caught as ZeroCostPolicyError;
    expect(policyError.code).toBe("BLOCKED_BY_ZERO_COST_POLICY");
    expect(policyError.decision.reasons).toContain("BILLABLE_OVERAGE");
  });

  it("returns the decision when the offer is compliant", () => {
    const decision = assertZeroCost(compliant());

    expect(decision.allowed).toBe(true);
    expect(decision.code).toBe("ALLOWED");
  });

  it("throws ZeroCostPolicyError, not a TypeError, for an incomplete descriptor", () => {
    let caught: unknown;
    try {
      assertZeroCost({} as PlanDescriptor);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ZeroCostPolicyError);
  });
});
