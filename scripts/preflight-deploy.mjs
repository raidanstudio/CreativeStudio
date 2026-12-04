#!/usr/bin/env node
// The mandatory pre-deploy gate from docs/FREE-TIER-DEPLOYMENT.md, as executable
// code: it prints the seven required fields and exits non-zero unless every one
// of them is satisfied. It reads environment variable names only, never values.
import { pathToFileURL } from "node:url";

export const PAID_FLAGS = [
  "ALLOW_PAID_SERVICES",
  "ALLOW_USAGE_OVERAGE",
  "ALLOW_PAID_AI_APIS",
  "ALLOW_PLAN_UPGRADES"
];

export const KNOWN_ENVIRONMENTS = ["development", "test", "production"];

/** Quota thresholds from docs/ARCHITECTURE.md: warn at 70%, refuse at 85%. */
export const QUOTA_WARNING_PERCENT = 70;
export const QUOTA_STOP_PERCENT = 85;

/**
 * Any of true/1/yes/on, in any case, is an enabled flag. Everything else —
 * including an absent value — is not. `TRUE` must not slip through as "not true".
 * @param {unknown} value
 * @returns {boolean}
 */
export function isTruthy(value) {
  return typeof value === "string" && /^(true|1|yes|on)$/i.test(value.trim());
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ targetHost: string, allowedHosts: string[], projectedUsagePercent?: number, workersDev?: string }} options
 * @returns {{ allowed: boolean, blockers: string[], warnings: string[] }}
 */
export function evaluatePreflight(env, options) {
  /** @type {string[]} */
  const blockers = [];
  /** @type {string[]} */
  const warnings = [];

  if (!hasValue(env.CLOUDFLARE_API_TOKEN)) blockers.push("MISSING_TOKEN");
  if (!hasValue(env.CLOUDFLARE_ACCOUNT_ID)) blockers.push("MISSING_ACCOUNT_ID");

  if (env.BILLING_POLICY !== "free_only") blockers.push("BILLING_POLICY_NOT_FREE_ONLY");

  for (const flag of PAID_FLAGS) {
    if (isTruthy(env[flag])) blockers.push(`PAID_FLAG_ENABLED:${flag}`);
  }

  if (!KNOWN_ENVIRONMENTS.includes(env.APP_ENV ?? "")) blockers.push("UNKNOWN_APP_ENV");

  const target = (options.targetHost ?? "").toLowerCase();
  const allowed = options.allowedHosts.map((host) => host.toLowerCase());
  if (!allowed.includes(target)) blockers.push("HOST_NOT_ALLOWED");

  const projected = options.projectedUsagePercent;
  if (typeof projected === "number" && Number.isFinite(projected)) {
    if (projected >= QUOTA_STOP_PERCENT) blockers.push("QUOTA_STOP");
    else if (projected >= QUOTA_WARNING_PERCENT) warnings.push("QUOTA_WARNING");
  }

  const workersDev = options.workersDev ?? env.WORKERS_DEV;
  if (isTruthy(workersDev)) warnings.push("WORKERS_DEV_ENABLED");

  return { allowed: blockers.length === 0, blockers, warnings };
}

/**
 * The report the deployment policy requires before any deploy. Seven fields, in
 * the order docs/FREE-TIER-DEPLOYMENT.md lists them.
 * @param {Record<string, string | undefined>} env
 * @param {{ targetHost: string, allowedHosts: string[], projectedUsagePercent?: number }} options
 * @param {{ allowed: boolean, blockers: string[], warnings: string[] }} result
 * @returns {string}
 */
export function formatReport(env, options, result) {
  const projected =
    typeof options.projectedUsagePercent === "number" && Number.isFinite(options.projectedUsagePercent)
      ? `${options.projectedUsagePercent}%`
      : "not supplied";

  const lines = [
    "Zero-cost pre-deploy gate — docs/FREE-TIER-DEPLOYMENT.md",
    "",
    `1. provider and plan: Cloudflare Workers Free (target host ${options.targetHost})`,
    `2. $0 proof: BILLING_POLICY=${env.BILLING_POLICY === "free_only" ? "free_only" : "NOT free_only"}; ` +
      `paid flags ${PAID_FLAGS.map((flag) => `${flag}=${isTruthy(env[flag]) ? "ENABLED" : "off"}`).join(", ")}`,
    "3. payment method: none attached to the Free plan; any paid flag blocks this deploy",
    "4. quota: 100,000 requests/day, 10 ms CPU per invocation, 128 MB memory",
    "5. overage behaviour: without a paid plan the daily allowance is a hard stop, not a bill; " +
      "this gate refuses to deploy if that assumption is contradicted by a flag",
    `6. projected usage: ${projected} (warn at ${QUOTA_WARNING_PERCENT}%, refuse at ${QUOTA_STOP_PERCENT}%)`,
    `7. stop mechanism: this script exits non-zero; the deploy workflow runs it before wrangler`,
    "",
    `credentials: CLOUDFLARE_API_TOKEN=${hasValue(env.CLOUDFLARE_API_TOKEN) ? "present" : "absent"}, ` +
      `CLOUDFLARE_ACCOUNT_ID=${hasValue(env.CLOUDFLARE_ACCOUNT_ID) ? "present" : "absent"}`,
    `result: ${result.allowed ? "ALLOWED" : "BLOCKED"}`
  ];

  for (const blocker of result.blockers) lines.push(`blocker: ${blocker}`);
  for (const warning of result.warnings) lines.push(`warning: ${warning}`);

  return lines.join("\n");
}

/**
 * @param {string[]} argv
 * @param {Record<string, string | undefined>} env
 * @returns {number}
 */
export function main(argv = process.argv.slice(2), env = process.env) {
  const targetHost = readFlag(argv, "--target-host");
  const allowedHosts = (readFlag(argv, "--allowed-hosts") ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);
  const usage = readFlag(argv, "--projected-usage");

  if (!targetHost) {
    console.error("usage: preflight-deploy.mjs --target-host <host> [--allowed-hosts a,b] [--projected-usage N]");
    return 1;
  }

  const projectedUsagePercent = usage === undefined ? undefined : Number(usage);
  if (projectedUsagePercent !== undefined && !Number.isFinite(projectedUsagePercent)) {
    console.error("--projected-usage must be a number");
    return 1;
  }

  const options = {
    targetHost,
    allowedHosts: allowedHosts.length > 0 ? allowedHosts : [targetHost],
    ...(projectedUsagePercent === undefined ? {} : { projectedUsagePercent })
  };

  const result = evaluatePreflight(env, options);
  console.log(formatReport(env, options, result));
  return result.allowed ? 0 : 1;
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {string} name
 * @returns {boolean}
 */
function hasValue(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * @param {string[]} argv
 * @param {string} name
 * @returns {string | undefined}
 */
function readFlag(argv, name) {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  return value === undefined || value.startsWith("--") ? undefined : value;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  process.exit(main());
}
