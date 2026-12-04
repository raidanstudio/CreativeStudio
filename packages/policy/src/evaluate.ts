import { QUOTA_STOP_PERCENT, QUOTA_WARNING_PERCENT } from "./quota.ts";
import type { Decision, PlanDescriptor, ReasonCode } from "./types.ts";

/** Reasons that inform the operator without contradicting the zero-cost rule. */
const ADVISORY_REASONS: ReadonlySet<ReasonCode> = new Set<ReasonCode>([
  "QUOTA_WARNING_THRESHOLD",
  "PAYMENT_METHOD_ON_FILE"
]);

/**
 * Decides whether an offer may be used under the current USD 0 policy.
 *
 * Default-deny: the descriptor must *prove* the offer is recurring-free, free of
 * trial credit, free of billable overage, and not metered. An absent or
 * unreadable field is treated as unsafe, never as the safe value. Every violated
 * rule is reported, in rule order, so an operator fixes the whole offer at once
 * instead of one rejection per attempt.
 *
 * The parameter is `Partial` because this function is also the last line of
 * defence for descriptors assembled from JSON or environment variables, which
 * TypeScript cannot guarantee at runtime.
 */
export function evaluatePlan(descriptor: Partial<PlanDescriptor>): Decision {
  const reasons: ReasonCode[] = [];
  const provider = typeof descriptor.provider === "string" ? descriptor.provider.trim() : "";
  const plan = typeof descriptor.plan === "string" ? descriptor.plan.trim() : "";

  // `undefined !== 0` blocks a descriptor that omits the price entirely.
  if (descriptor.monthlyCostUsd !== 0) reasons.push("PAID_PLAN");
  if (provider === "" || plan === "") reasons.push("MISSING_OFFER_IDENTITY");
  if (descriptor.recurringFree !== true) reasons.push("NOT_RECURRING_FREE");
  if (descriptor.trialCreditDependent !== false) reasons.push("TRIAL_CREDIT_DEPENDENCY");
  if (descriptor.overageBillable !== false) reasons.push("BILLABLE_OVERAGE");
  if (descriptor.meteredBilling !== false) reasons.push("METERED_BILLING");

  const usagePercent = descriptor.usagePercent;
  if (typeof usagePercent === "number" && Number.isFinite(usagePercent)) {
    if (usagePercent >= QUOTA_STOP_PERCENT) reasons.push("QUOTA_STOP_THRESHOLD");
    else if (usagePercent >= QUOTA_WARNING_PERCENT) reasons.push("QUOTA_WARNING_THRESHOLD");
  }

  if (descriptor.paymentMethodRequired === true) reasons.push("PAYMENT_METHOD_ON_FILE");

  const allowed = reasons.every((reason) => ADVISORY_REASONS.has(reason));

  return {
    allowed,
    code: allowed ? "ALLOWED" : "BLOCKED_BY_ZERO_COST_POLICY",
    reasons
  };
}
