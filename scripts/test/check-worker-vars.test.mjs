import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluateWorkerConfig, parseWranglerConfig } from "../check-worker-vars.mjs";

const config = parseWranglerConfig(readFileSync("apps/api/wrangler.toml", "utf8"));

/** Builds a config from TOML the same way the real file is read. */
const fromToml = (body) => parseWranglerConfig(body);

const PRODUCTION = `
name = "raidanstudio-api"
workers_dev = false

[vars]
BILLING_POLICY = "free_only"

[env.production]
name = "raidanstudio-api"
workers_dev = false

[env.production.vars]
BILLING_POLICY = "free_only"
DEPLOYMENT_ENV = "production"
ALLOW_PAID_SERVICES = "false"
ALLOW_USAGE_OVERAGE = "false"
ALLOW_PAID_AI_APIS = "false"
ALLOW_PLAN_UPGRADES = "false"
AUTH_ISSUER = "https://ljzpdhwmpvuipjiupckj.supabase.co/auth/v1"
AUTH_AUDIENCE = "authenticated"
RATE_LIMIT_PER_MINUTE = "60"
QUOTA_USAGE_PERCENT = "0"
`;

describe("worker configuration gate", () => {
  it("reads the environment variables that will actually ship", () => {
    const production = config.envs.production;
    expect(production.vars.BILLING_POLICY).toBe("free_only");
    expect(production.vars.DEPLOYMENT_ENV).toBe("production");
    expect(production.vars.ALLOW_PAID_SERVICES).toBe("false");
    expect(config.envs.development.vars.DEPLOYMENT_ENV).toBe("development");
  });

  it("accepts both declarable environments as they are committed", () => {
    expect(evaluateWorkerConfig(config, "production").blockers).toEqual([]);
    expect(evaluateWorkerConfig(config, "development").blockers).toEqual([]);
  });

  it("blocks a paid flag typed into the file that ships", () => {
    const mutated = fromToml(PRODUCTION.replace('ALLOW_PAID_SERVICES = "false"', 'ALLOW_PAID_SERVICES = "true"'));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain(
      "PAID_FLAG_ENABLED:ALLOW_PAID_SERVICES"
    );
  });

  it("blocks an uppercase paid flag in the file that ships", () => {
    const mutated = fromToml(PRODUCTION.replace('ALLOW_PLAN_UPGRADES = "false"', 'ALLOW_PLAN_UPGRADES = "TRUE"'));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain(
      "PAID_FLAG_ENABLED:ALLOW_PLAN_UPGRADES"
    );
  });

  it("blocks production that does not declare every paid flag as false", () => {
    const mutated = fromToml(PRODUCTION.replace('ALLOW_PAID_AI_APIS = "false"\n', ""));
    const result = evaluateWorkerConfig(mutated, "production");
    expect(result.blockers).toContain("PAID_FLAG_UNDECLARED:ALLOW_PAID_AI_APIS");
  });

  it("blocks a missing or non-free billing policy", () => {
    const mutated = fromToml(PRODUCTION.replaceAll('BILLING_POLICY = "free_only"', 'BILLING_POLICY = "paid"'));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain(
      "BILLING_POLICY_NOT_FREE_ONLY:production"
    );
  });

  it("blocks a deployment env that does not match the target", () => {
    const mutated = fromToml(PRODUCTION.replace('DEPLOYMENT_ENV = "production"', 'DEPLOYMENT_ENV = "development"'));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain(
      "DEPLOYMENT_ENV_MISMATCH:expected production, found development"
    );
  });

  it("blocks an environment that is not declared in the file", () => {
    expect(evaluateWorkerConfig(config, "staging").blockers).toContain("UNKNOWN_ENVIRONMENT:staging");
  });

  it("blocks a non-https auth issuer", () => {
    const mutated = fromToml(
      PRODUCTION.replace(
        'AUTH_ISSUER = "https://ljzpdhwmpvuipjiupckj.supabase.co/auth/v1"',
        'AUTH_ISSUER = "http://ljzpdhwmpvuipjiupckj.supabase.co/auth/v1"'
      )
    );
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain(
      "AUTH_ISSUER_NOT_HTTPS"
    );
  });

  it("blocks a missing auth audience", () => {
    const mutated = fromToml(PRODUCTION.replace('AUTH_AUDIENCE = "authenticated"\n', ""));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain("AUTH_AUDIENCE_MISSING");
  });

  it("blocks a rate limit of zero", () => {
    const mutated = fromToml(PRODUCTION.replace('RATE_LIMIT_PER_MINUTE = "60"', 'RATE_LIMIT_PER_MINUTE = "0"'));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain("RATE_LIMIT_INVALID");
  });

  it("blocks a quota percentage above one hundred", () => {
    const mutated = fromToml(PRODUCTION.replace('QUOTA_USAGE_PERCENT = "0"', 'QUOTA_USAGE_PERCENT = "101"'));
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain("QUOTA_PERCENT_INVALID");
  });

  it("blocks a shared secret written into the shipped file", () => {
    const mutated = fromToml(
      PRODUCTION.replace(
        'AUTH_AUDIENCE = "authenticated"',
        'AUTH_AUDIENCE = "authenticated"\nAUTH_SECRET = "should-not-be-here"'
      )
    );
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContain("AUTH_SECRET_IN_VARS");
  });

  it("warns when workers.dev is left open in production", () => {
    const mutated = fromToml(PRODUCTION.replace(/workers_dev = false/g, "workers_dev = true"));
    const result = evaluateWorkerConfig(mutated, "production");
    expect(result.allowed).toBe(true);
    expect(result.warnings).toContain("WORKERS_DEV_ENABLED:production");
  });

  it("treats workers_dev as inherited from the top level when the env omits it", () => {
    // Remove only the value under [env.production]; open workers.dev at the top level.
    const mutated = fromToml(
      PRODUCTION.replace(/\[env\.production\][\s\S]*?workers_dev = false\n/, "[env.production]\n").replace(
        /^workers_dev = false$/m,
        "workers_dev = true"
      )
    );
    expect(mutated.envs.production.workers_dev).toBeUndefined();
    expect(evaluateWorkerConfig(mutated, "production").warnings).toContain(
      "WORKERS_DEV_ENABLED:production"
    );
  });

  it("fails closed on TOML it cannot read instead of reporting it safe", () => {
    const mutated = fromToml(`${PRODUCTION}\n[env.production.vars.extra]\nnested = "table"\n`);
    expect(evaluateWorkerConfig(mutated, "production").blockers).toContainEqual(
      expect.stringContaining("PARSE_ERROR")
    );
  });

  it("ignores comments and a commented-out route block", () => {
    expect(config.errors).toEqual([]);
    expect(evaluateWorkerConfig(config, "production").blockers).toEqual([]);
  });
});
