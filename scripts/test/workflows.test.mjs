import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Git checks these out as CRLF on Windows; every assertion below should not care. */
const readWorkflow = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

const deploy = readWorkflow(".github/workflows/deploy.yml");
const ci = readWorkflow(".github/workflows/ci.yml");

/**
 * Returns the keys directly under `on:` — the list of triggers — or null when the
 * block is written in a form this reads as unsafe (inline flow list, scalar).
 * @param {string} source
 * @returns {string[] | null}
 */
function triggerKeys(source) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith("on:"));
  if (start === -1) return null;
  if (lines[start].slice("on:".length).trim() !== "") return null;

  const keys = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.startsWith(" ")) break;
    const match = /^ {2}([A-Za-z_][\w-]*):/.exec(line);
    if (match) keys.push(match[1]);
  }
  return keys;
}

/**
 * The lines of one `- name: <name>` step, so an assertion cannot accidentally
 * match a different step in the same file.
 * @param {string} source
 * @param {string} name
 * @returns {string | null}
 */
function stepBody(source, name) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `- name: ${name}`);
  if (start === -1) return null;

  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^ {6}- /.test(lines[index])) break;
    body.push(lines[index]);
  }
  return body.join("\n");
}

describe("deploy workflow", () => {
  it("is manual only, with workflow_dispatch as its single trigger", () => {
    expect(triggerKeys(deploy)).toEqual(["workflow_dispatch"]);
  });

  it("reads the same answers from a Windows checkout with CRLF endings", () => {
    // The previous version injected triggers with an LF-only regex, so on a CRLF
    // checkout the injection silently did nothing and this suite failed locally
    // while passing in Linux CI.
    const crlf = deploy.replace(/\n/g, "\r\n");

    expect(triggerKeys(crlf)).toEqual(["workflow_dispatch"]);
    expect(stepBody(crlf, "Deploy")).toMatch(/run:\s*npx wrangler deploy --env/);
    // And the fixtures themselves are normalized, so an LF-only injection regex
    // can never silently no-op again.
    expect(deploy).not.toContain("\r");
  });

  it("rejects every automatic trigger spelling, not just push and pull_request", () => {
    const base = deploy;
    const inject = (trigger) =>
      base.replace(/^on:\n {2}workflow_dispatch:/m, `on:\n  ${trigger}:\n  workflow_dispatch:`);

    for (const trigger of [
      "push",
      "pull_request",
      "pull_request_target",
      "workflow_run",
      "schedule",
      "release",
      "repository_dispatch",
      "workflow_call"
    ]) {
      expect(triggerKeys(inject(trigger))).not.toEqual(["workflow_dispatch"]);
    }

    // Flow style and scalars are unreadable as an allowlist, so they are rejected.
    expect(triggerKeys(base.replace(/^on:\n {2}workflow_dispatch:/m, "on: [push, workflow_dispatch]"))).toBeNull();
    expect(triggerKeys(base.replace(/^on:\n {2}workflow_dispatch:/m, "on: push"))).toBeNull();
  });

  it("pins the deploy to main so approval cannot cover an unreviewed branch", () => {
    expect(deploy).toMatch(/if:\s*github\.ref_name\s*==\s*'main'/);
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

  it("runs preflight, the artifact gate, the bundle, the deploy, then the health check", () => {
    const order = [
      "Preflight (zero-cost gate)",
      "Worker artifact gate (configuration that ships)",
      "Bundle the target environment (no deploy)",
      "Deploy",
      "Health check (live)"
    ];

    const positions = order.map((name) => deploy.indexOf(`- name: ${name}`));
    for (const position of positions) expect(position).toBeGreaterThan(-1);
    expect(positions.toSorted((a, b) => a - b)).toEqual(positions);
  });

  it("cannot pass while its Deploy step is missing or still a dry run", () => {
    const step = stepBody(deploy, "Deploy");

    expect(step).not.toBeNull();
    expect(step).toMatch(/run:\s*npx wrangler deploy --env/);
    expect(step).not.toContain("--dry-run");
  });

  it("checks the health of the environment it deployed, not just any 200", () => {
    const step = stepBody(deploy, "Health check (live)");

    expect(step).toContain("npm run health");
    expect(step).toContain('--expect-environment "${{ inputs.environment }}"');
  });

  it("keeps CI's gates and runs the artifact gate and the runtime proof", () => {
    expect(ci).toContain("npm run verify");
    expect(ci).toContain("check-no-secrets.mjs");
    expect(ci).toContain("check:worker-vars");
    expect(ci).toContain("worker-e2e");
    expect(ci).toContain("npm run test:e2e");
  });
});
