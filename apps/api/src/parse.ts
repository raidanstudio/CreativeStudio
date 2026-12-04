import type { PlanDescriptor } from "@raidan/policy";

export type ParseResult =
  | { ok: true; value: PlanDescriptor }
  | { ok: false; errors: string[] };

const BOOLEAN_FIELDS = [
  "recurringFree",
  "trialCreditDependent",
  "paymentMethodRequired",
  "overageBillable"
] as const;

const isNonNegativeNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/**
 * Validates an untrusted request body into a PlanDescriptor.
 * Collects every problem so a caller can fix the whole descriptor at once.
 */
export function parsePlanDescriptor(input: unknown): ParseResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: ["body: must be a JSON object"] };
  }

  const record = input as Record<string, unknown>;
  const errors: string[] = [];

  const provider = typeof record.provider === "string" ? record.provider.trim() : "";
  if (provider === "") errors.push("provider: must be a non-empty string");

  const plan = typeof record.plan === "string" ? record.plan.trim() : "";
  if (plan === "") errors.push("plan: must be a non-empty string");

  if (!isNonNegativeNumber(record.monthlyCostUsd)) {
    errors.push("monthlyCostUsd: must be a finite number >= 0");
  }

  for (const field of BOOLEAN_FIELDS) {
    if (typeof record[field] !== "boolean") {
      errors.push(`${field}: must be a boolean`);
    }
  }

  const { usagePercent } = record;
  if (usagePercent !== undefined && !isNonNegativeNumber(usagePercent)) {
    errors.push("usagePercent: must be a finite number >= 0 when present");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const value: PlanDescriptor = {
    provider,
    plan,
    monthlyCostUsd: record.monthlyCostUsd as number,
    recurringFree: record.recurringFree as boolean,
    trialCreditDependent: record.trialCreditDependent as boolean,
    paymentMethodRequired: record.paymentMethodRequired as boolean,
    overageBillable: record.overageBillable as boolean
  };

  if (usagePercent !== undefined) {
    value.usagePercent = usagePercent as number;
  }

  return { ok: true, value };
}
