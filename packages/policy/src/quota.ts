/** Warn the operator at 70 percent of a published allowance (docs/ARCHITECTURE.md). */
export const QUOTA_WARNING_PERCENT = 70;
/** Stop the feature before the allowance is crossed (docs/ARCHITECTURE.md). */
export const QUOTA_STOP_PERCENT = 85;

export type QuotaLevel = "ok" | "warn" | "stop";

export type QuotaThresholds = {
  warnPercent?: number;
  stopPercent?: number;
};

export type QuotaReport = {
  level: QuotaLevel;
  usagePercent: number;
};

/**
 * Classifies current usage against the free-tier thresholds.
 *
 * A measurement that is missing, negative, or not finite is treated as zero
 * usage: an unknown number must not be able to stop a compliant service, and it
 * must never be read as a safe number either — the caller passes real usage.
 */
export function checkQuota(usagePercent: number, thresholds: QuotaThresholds = {}): QuotaReport {
  const usable = Number.isFinite(usagePercent) && usagePercent > 0 ? usagePercent : 0;
  const warnPercent = thresholds.warnPercent ?? QUOTA_WARNING_PERCENT;
  const stopPercent = thresholds.stopPercent ?? QUOTA_STOP_PERCENT;

  const level: QuotaLevel =
    usable >= stopPercent ? "stop" : usable >= warnPercent ? "warn" : "ok";

  return { level, usagePercent: usable };
}
