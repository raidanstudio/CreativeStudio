import { describe, expect, it } from "vitest";
import { evaluatePreflight, isTruthy } from "../preflight-deploy.mjs";

const base = {
  CLOUDFLARE_API_TOKEN: "token-present",
  CLOUDFLARE_ACCOUNT_ID: "account-present",
  APP_ENV: "production",
  BILLING_POLICY: "free_only"
};
const options = { targetHost: "api.raidanstudio.com", allowedHosts: ["api.raidanstudio.com"] };

describe("preflight", () => {
  it.each(["true", "TRUE", "1", "yes", "On", " on "])("treats %s as true", (value) => {
    expect(isTruthy(value)).toBe(true);
  });

  it.each(["false", "0", "no", "", undefined])("treats %s as false", (value) => {
    expect(isTruthy(value)).toBe(false);
  });

  it("allows a fully declared zero-cost environment", () => {
    expect(evaluatePreflight(base, options)).toEqual({ allowed: true, blockers: [], warnings: [] });
  });

  it("blocks an absent and a non-free billing policy", () => {
    expect(evaluatePreflight({ ...base, BILLING_POLICY: "" }, options).blockers).toContain(
      "BILLING_POLICY_NOT_FREE_ONLY"
    );
    expect(evaluatePreflight({ ...base, BILLING_POLICY: "paid" }, options).blockers).toContain(
      "BILLING_POLICY_NOT_FREE_ONLY"
    );
  });

  it("blocks an uppercase truthy paid flag", () => {
    expect(evaluatePreflight({ ...base, ALLOW_PAID_SERVICES: "TRUE" }, options).blockers).toContain(
      "PAID_FLAG_ENABLED:ALLOW_PAID_SERVICES"
    );
  });

  it("blocks missing credentials", () => {
    const rest = { ...base };
    delete rest.CLOUDFLARE_API_TOKEN;
    delete rest.CLOUDFLARE_ACCOUNT_ID;
    expect(evaluatePreflight(rest, options).blockers).toEqual(
      expect.arrayContaining(["MISSING_TOKEN", "MISSING_ACCOUNT_ID"])
    );
  });

  it("blocks an unknown app env and a host outside the allowlist", () => {
    expect(evaluatePreflight({ ...base, APP_ENV: "prod" }, options).blockers).toContain(
      "UNKNOWN_APP_ENV"
    );
    expect(
      evaluatePreflight(base, { ...options, targetHost: "evil.example" }).blockers
    ).toContain("HOST_NOT_ALLOWED");
  });

  it("warns at exactly 70 and blocks at exactly 85", () => {
    const warn = evaluatePreflight(base, { ...options, projectedUsagePercent: 70 });
    expect(warn.allowed).toBe(true);
    expect(warn.warnings).toContain("QUOTA_WARNING");

    const stop = evaluatePreflight(base, { ...options, projectedUsagePercent: 85 });
    expect(stop.allowed).toBe(false);
    expect(stop.blockers).toContain("QUOTA_STOP");
  });

  it("warns when workers.dev is exposed", () => {
    expect(evaluatePreflight({ ...base, WORKERS_DEV: "true" }, options).warnings).toContain(
      "WORKERS_DEV_ENABLED"
    );
  });
});
