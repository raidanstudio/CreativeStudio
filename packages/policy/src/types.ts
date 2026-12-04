/**
 * A provider offer as it must be described before anything is created or deployed.
 * Mirrors the mandatory pre-deploy gate in docs/FREE-TIER-DEPLOYMENT.md.
 */
export type PlanDescriptor = {
  /** Provider name, for example "cloudflare" or "supabase". */
  provider: string;
  /** Exact plan name as the provider publishes it. */
  plan: string;
  /** Recurring monthly price in USD. Only 0 is allowed. */
  monthlyCostUsd: number;
  /** True when the allowance recurs, false for a trial or promotional credit. */
  recurringFree: boolean;
  /** True when operating depends on expiring credits. */
  trialCreditDependent: boolean;
  /** True when a card or payment method must be on file. */
  paymentMethodRequired: boolean;
  /** True when usage past the allowance can be billed automatically. */
  overageBillable: boolean;
  /** True when the provider bills per request, token, or compute unit instead of a monthly price. */
  meteredBilling: boolean;
  /** Current usage as a percentage of the published allowance, when known. */
  usagePercent?: number;
};

export type ReasonCode =
  | "PAID_PLAN"
  | "MISSING_OFFER_IDENTITY"
  | "NOT_RECURRING_FREE"
  | "TRIAL_CREDIT_DEPENDENCY"
  | "BILLABLE_OVERAGE"
  | "METERED_BILLING"
  | "QUOTA_STOP_THRESHOLD"
  | "QUOTA_WARNING_THRESHOLD"
  | "PAYMENT_METHOD_ON_FILE";

export type DecisionCode = "ALLOWED" | "BLOCKED_BY_ZERO_COST_POLICY";

export type Decision = {
  allowed: boolean;
  code: DecisionCode;
  reasons: ReasonCode[];
};
