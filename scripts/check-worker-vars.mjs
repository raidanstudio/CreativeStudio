#!/usr/bin/env node
// The artifact gate: it reads the configuration that will actually ship
// (apps/api/wrangler.toml) instead of the runner's environment, so a paid flag or a
// missing policy typed into the file is caught before `wrangler deploy`, not by a 503
// after it. Nothing here needs credentials and nothing is deployed.
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isTruthy, PAID_FLAGS } from "./preflight-deploy.mjs";

/** Environments that may be deployed. Anything else is a configuration mistake. */
export const DEPLOYABLE_ENVIRONMENTS = ["development", "production"];

/**
 * @typedef {{ vars: Record<string, string | number | boolean>, workers_dev?: boolean }} Node
 * @typedef {{ top: Node, envs: Record<string, Node>, errors: string[] }} WorkerConfig
 */

/**
 * Parses the subset of TOML this repository's wrangler.toml uses: comments, quoted
 * strings, booleans, numbers, and the tables `[vars]`, `[env.<name>]`,
 * `[env.<name>.vars]`. Anything else becomes a parse error rather than being
 * skipped, because a configuration this gate cannot read must not be reported safe.
 * @param {string} source
 * @returns {WorkerConfig}
 */
export function parseWranglerConfig(source) {
  /** @type {WorkerConfig} */
  const config = { top: { vars: {} }, envs: {}, errors: [] };
  /** @type {Node | null} */
  let table = config.top;
  let inVars = false;

  source.split(/\r?\n/).forEach((raw, index) => {
    const lineNumber = index + 1;
    const line = stripComment(raw).trim();
    if (line === "") return;

    if (line.startsWith("[[")) {
      config.errors.push(`line ${lineNumber}: array-of-tables is not supported (${line})`);
      table = null;
      return;
    }

    if (line.startsWith("[")) {
      const name = line.replace(/^\[/, "").replace(/\]$/, "").trim();
      const parts = name.split(".").map((part) => part.trim());

      if (parts.length === 1 && parts[0] === "vars") {
        table = config.top;
        inVars = true;
        return;
      }
      if (parts.length === 2 && parts[0] === "env" && parts[1] !== "") {
        config.envs[parts[1]] ??= { vars: {} };
        table = config.envs[parts[1]];
        inVars = false;
        return;
      }
      if (parts.length === 3 && parts[0] === "env" && parts[2] === "vars") {
        config.envs[parts[1]] ??= { vars: {} };
        table = config.envs[parts[1]];
        inVars = true;
        return;
      }

      config.errors.push(`line ${lineNumber}: unsupported table [${name}]`);
      table = null;
      return;
    }

    const equals = indexOfUnquoted(line, "=");
    if (equals === -1) {
      config.errors.push(`line ${lineNumber}: expected key = value`);
      return;
    }

    const key = line.slice(0, equals).trim().replace(/^"(.*)"$/, "$1");
    if (key === "") {
      config.errors.push(`line ${lineNumber}: empty key`);
      return;
    }

    const parsed = parseValue(line.slice(equals + 1).trim());
    if (!parsed.ok) {
      config.errors.push(`line ${lineNumber}: ${parsed.error} for ${key}`);
      return;
    }
    if (table === null) return;

    /** @type {Record<string, unknown>} */
    const target = inVars ? table.vars : table;
    if (Object.hasOwn(target, key)) {
      config.errors.push(`line ${lineNumber}: duplicate key ${key}`);
      return;
    }
    target[key] = parsed.value;
  });

  return config;
}

/**
 * Checks the configuration the target environment will deploy with.
 * @param {WorkerConfig} config
 * @param {string} envName
 * @returns {{ allowed: boolean, blockers: string[], warnings: string[], vars: Record<string, unknown> }}
 */
export function evaluateWorkerConfig(config, envName) {
  /** @type {string[]} */
  const blockers = [];
  /** @type {string[]} */
  const warnings = [];

  for (const error of config.errors) blockers.push(`PARSE_ERROR:${error}`);

  const node = config.envs[envName];
  if (node === undefined) {
    blockers.push(`UNKNOWN_ENVIRONMENT:${envName}`);
    return { allowed: false, blockers, warnings, vars: {} };
  }

  const vars = node.vars;

  if (vars.BILLING_POLICY !== "free_only") blockers.push(`BILLING_POLICY_NOT_FREE_ONLY:${envName}`);

  // The health check requires this to match, so the file and the check agree
  // before anything is deployed.
  if (vars.DEPLOYMENT_ENV !== envName) {
    blockers.push(`DEPLOYMENT_ENV_MISMATCH:expected ${envName}, found ${String(vars.DEPLOYMENT_ENV)}`);
  }

  // Token verification must be configurable in the artifact itself, or every
  // protected route would answer 503 after the deploy.
  const issuer = vars.AUTH_ISSUER;
  if (typeof issuer !== "string" || !issuer.startsWith("https://")) {
    blockers.push("AUTH_ISSUER_NOT_HTTPS");
  }
  const audience = vars.AUTH_AUDIENCE;
  if (typeof audience !== "string" || audience.trim() === "") {
    blockers.push("AUTH_AUDIENCE_MISSING");
  }
  // A shared secret is a Worker secret, never a value in a file that is
  // committed and printed by this gate.
  if (Object.hasOwn(vars, "AUTH_SECRET")) blockers.push("AUTH_SECRET_IN_VARS");

  const rateLimit = Number(vars.RATE_LIMIT_PER_MINUTE);
  if (!Number.isInteger(rateLimit) || rateLimit < 1) blockers.push("RATE_LIMIT_INVALID");

  const quota = Number(vars.QUOTA_USAGE_PERCENT);
  if (!Number.isFinite(quota) || quota < 0 || quota > 100) blockers.push("QUOTA_PERCENT_INVALID");

  for (const flag of PAID_FLAGS) {
    if (Object.hasOwn(vars, flag) && isTruthy(String(vars[flag]))) {
      blockers.push(`PAID_FLAG_ENABLED:${flag}`);
    }
    // Production states the $0 assertion explicitly instead of relying on absence.
    if (envName === "production" && !Object.hasOwn(vars, flag)) {
      blockers.push(`PAID_FLAG_UNDECLARED:${flag}`);
    }
  }

  const effectiveWorkersDev = node.workers_dev ?? config.top.workers_dev ?? false;
  if (effectiveWorkersDev === true && envName === "production") {
    warnings.push(`WORKERS_DEV_ENABLED:${envName}`);
  }

  return { allowed: blockers.length === 0, blockers, warnings, vars };
}

/**
 * @param {string[]} argv
 * @returns {number}
 */
export function main(argv = process.argv.slice(2)) {
  const envName = readFlag(argv, "--env");
  const configPath = readFlag(argv, "--config") ?? path.join("apps", "api", "wrangler.toml");

  if (!envName) {
    console.error(
      `usage: check-worker-vars.mjs --env <${DEPLOYABLE_ENVIRONMENTS.join("|")}> [--config path]`
    );
    return 1;
  }

  let source;
  try {
    source = readFileSync(path.resolve(process.cwd(), configPath), "utf8");
  } catch (error) {
    console.error(`cannot read ${configPath}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }

  const config = parseWranglerConfig(source);
  const result = evaluateWorkerConfig(config, envName);

  const lines = [
    `Worker artifact gate — ${configPath} [env.${envName}]`,
    "",
    `variables that would ship: ${
      Object.keys(result.vars).length === 0
        ? "none"
        : Object.entries(result.vars)
            .toSorted(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
            .join(", ")
    }`,
    `workers_dev: ${String(config.envs[envName]?.workers_dev ?? config.top.workers_dev ?? false)}`,
    `result: ${result.allowed ? "ALLOWED" : "BLOCKED"}`
  ];

  for (const blocker of result.blockers) lines.push(`blocker: ${blocker}`);
  for (const warning of result.warnings) lines.push(`warning: ${warning}`);

  console.log(lines.join("\n"));
  return result.allowed ? 0 : 1;
}

/**
 * Cuts at the first `#` that is not inside a quoted string.
 * @param {string} line
 * @returns {string}
 */
function stripComment(line) {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "\\" && quoted) {
      index += 1;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (char === "#" && !quoted) return line.slice(0, index);
  }
  return line;
}

/**
 * @param {string} line
 * @param {string} needle
 * @returns {number}
 */
function indexOfUnquoted(line, needle) {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "\\" && quoted) {
      index += 1;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (char === needle && !quoted) return index;
  }
  return -1;
}

/**
 * @param {string} raw
 * @returns {{ ok: true, value: string | number | boolean } | { ok: false, error: string }}
 */
function parseValue(raw) {
  if (raw === "") return { ok: false, error: "empty value" };

  if (raw.startsWith('"')) {
    if (!raw.endsWith('"') || raw.length < 2) return { ok: false, error: "unterminated string" };
    const inner = raw.slice(1, -1);
    if (inner.includes('"')) return { ok: false, error: "unescaped quote in string" };
    return { ok: true, value: inner.replace(/\\\\/g, "\\") };
  }

  if (raw === "true") return { ok: true, value: true };
  if (raw === "false") return { ok: true, value: false };
  if (/^-?\d+(\.\d+)?$/.test(raw)) return { ok: true, value: Number(raw) };

  return { ok: false, error: `unsupported value ${raw}` };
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
