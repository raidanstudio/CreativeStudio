import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
const ci = readFileSync(".github/workflows/ci.yml", "utf8");

describe("deploy workflow", () => {
  it("is manual only", () => {
    expect(deploy).toMatch(/on:\s*\n\s+workflow_dispatch:/);
    expect(deploy).not.toMatch(/^\s+push:/m);
    expect(deploy).not.toMatch(/^\s+pull_request:/m);
  });

  it("declares a protected environment and no plaintext secrets", () => {
    expect(deploy).toContain("environment:");
    expect(deploy).toMatch(/\$\{\{\s*secrets\.CLOUDFLARE_API_TOKEN\s*\}\}/);
    expect(deploy).not.toMatch(/CLOUDFLARE_API_TOKEN\s*[:=]\s*[A-Za-z0-9_-]{20,}/);
  });

  it("scopes the cloud token to the steps that need it", () => {
    const jobLevelEnv = deploy.slice(0, deploy.indexOf("steps:"));
    expect(jobLevelEnv).not.toContain("secrets.CLOUDFLARE_API_TOKEN");
    expect(jobLevelEnv).not.toContain("secrets.CF_ACCESS_CLIENT_SECRET");
  });

  it("runs the preflight before the deploy and the health check after", () => {
    const preflight = deploy.indexOf("npm run preflight");
    const deployStep = deploy.indexOf("wrangler deploy");
    const health = deploy.indexOf("npm run health");

    expect(preflight).toBeGreaterThan(-1);
    expect(deployStep).toBeGreaterThan(preflight);
    expect(health).toBeGreaterThan(deployStep);
  });

  it("keeps CI's gates and runs the runtime proof", () => {
    expect(ci).toContain("npm run verify");
    expect(ci).toContain("check-no-secrets.mjs");
    expect(ci).toContain("worker-e2e");
    expect(ci).toContain("npm run test:e2e");
  });
});
