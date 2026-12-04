import { evaluatePlan } from "./evaluate.ts";
import type { Decision, PlanDescriptor } from "./types.ts";

/** Raised whenever an offer cannot be operated at USD 0. */
export class ZeroCostPolicyError extends Error {
  readonly code = "BLOCKED_BY_ZERO_COST_POLICY" as const;
  readonly decision: Decision;

  constructor(decision: Decision) {
    super(`Blocked by zero-cost policy: ${decision.reasons.join(", ")}`);
    this.name = "ZeroCostPolicyError";
    this.decision = decision;
  }
}

/** Returns the decision for a compliant offer and throws for anything else. */
export function assertZeroCost(descriptor: PlanDescriptor): Decision {
  const decision = evaluatePlan(descriptor);

  if (!decision.allowed) {
    throw new ZeroCostPolicyError(decision);
  }

  return decision;
}
