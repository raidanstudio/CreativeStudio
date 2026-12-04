import type { Decision, PlanDescriptor, ReasonCode } from "./types.ts";

export const QUOTA_WARNING_PERCENT = 70;
export const QUOTA_STOP_PERCENT = 85;

/** Reasons that inform the operator without contradicting the zero-cost rule. */
const ADVISORY_REASONS: ReadonlySet<ReasonCode> = new Set<ReasonCode>([
  "QUOTA_WARNING_THRESHOLD",
  "PAYMENT_METHOD_ON_FILE"
]);

/**
 * Decides whether an offer may be used under the current USD 0 policy.
 *
 * Default-deny: anything the descriptor does not prove to be recurring-free and
 * overage-safe is blocked. Every violated rule is reported, in rule order, so an
 * operator fixes the whole offer at once instead of one rejection per attempt.
 */
export function evaluatePlan(descriptor: PlanDescriptor): Decision {
  const reasons: ReasonCode[] = [];
  const provider = descriptor.provider.trim();
  const plan = descriptor.plan.trim();

  if (descriptor.monthlyCostUsd !== 0) reasons.push("PAID_PLAN");
  if (provider === "" || plan === "") reasons.push("MISSING_OFFER_IDENTITY");
  if (!descriptor.recurringFree) reasons.push("NOT_RECURRING_FREE");
  if (descriptor.trialCreditDependent) reasons.push("TRIAL_CREDIT_DEPENDENCY");
  if (descriptor.overageBillable) reasons.push("BILLABLE_OVERAGE");

  const usagePercent = descriptor.usagePercent;
  if (usagePercent !== undefined) {
    if (usagePercent >= QUOTA_STOP_PERCENT) reasons.push("QUOTA_STOP_THRESHOLD");
    else if (usagePercent >= QUOTA_WARNING_PERCENT) reasons.push("QUOTA_WARNING_THRESHOLD");
  }

  if (descriptor.paymentMethodRequired) reasons.push("PAYMENT_METHOD_ON_FILE");

  const allowed = reasons.every((reason) => ADVISORY_REASONS.has(reason));

  return {
    allowed,
    code: allowed ? "ALLOWED" : "BLOCKED_BY_ZERO_COST_POLICY",
    reasons
  };
}
