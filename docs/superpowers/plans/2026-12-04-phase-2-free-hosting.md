# Phase 2 — Free Hosting Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Phase 1 Worker deployable to Cloudflare Free through a manual, gated pipeline whose every pre-deploy claim is checked by code and whose post-deploy state is proven by a live health check — without spending money or touching the cloud until the owner supplies credentials and approves a deploy.

**Architecture:** Three small, dependency-free Node scripts carry the risk: a pre-deploy gate (the mandatory report from `docs/FREE-TIER-DEPLOYMENT.md`, executable), a health checker that refuses anything but the exact zero-cost payload, and a local end-to-end harness that starts the real Worker in `wrangler dev` and proves both the healthy and the fail-closed path. A `workflow_dispatch`-only GitHub workflow composes them; nothing deploys on push.

**Tech Stack:** Node 22+ ESM, `wrangler` 4 (already a devDependency), Cloudflare Workers Free, GitHub Actions, Vitest.

**Spec:** `docs/EXECUTION-PLAN.md` Phase 2, `docs/FREE-TIER-DEPLOYMENT.md` (mandatory pre-deploy gate), `docs/SUBDOMAINS.md` (DNS rules), `docs/ARCHITECTURE.md`, `AGENTS.md`.

## Global Constraints

- Incremental spend stays **USD 0**; Cloudflare Workers Free only (100,000 requests/day, 10 ms CPU, 128 MB).
- No Workers Paid, no Pages paid features, no Access paid tier, no R2/D1/KV/Queue bindings, no Railway Hobby/Pro.
- **Manual deploy only.** No workflow may deploy on `push` or `pull_request`.
- **No DNS/custom hostname until the origin is deployed and health-checked** (`docs/SUBDOMAINS.md`).
- Never claim a deployment is ready without a live health check.
- No secret value in the repository, in logs, or in `D:\CreativeStudio`; secrets live in GitHub environment secrets (or the platform secret store).
- Stop work at **70%** of a quota, hard stop at **85%** (`docs/ARCHITECTURE.md`).
- Preserve every existing resource; create nothing that is not in this plan.
- Work in `D:\Repos\CreativeStudio`; `D:\CreativeStudio` stays sync-only.

## Review Focus

1. `ALLOW_PAID_SERVICES=TRUE` (uppercase, or `yes`/`on`/`1`) — must block the deploy, not pass as "not true" (Task 1).
2. A `/healthz` that returns `200` with an HTML Access login page — must fail, never count as healthy (Task 2).
3. A `/healthz` that returns `200` with `billingPolicy: "paid"` — must fail (Task 2).
4. A deploy workflow that could run on `push` (someone adds a trigger later) — a test reads the workflow file and fails if `push:`/`pull_request:` appears under `on:` (Task 5).
5. Quota estimate of exactly 70 → warning only; 85 → blocker (Task 1 boundary tests).

---

### Task 1: Pre-deploy gate

**Files:**
- Create: `scripts/preflight-deploy.mjs`
- Test: `scripts/test/preflight-deploy.test.mjs`

**Interfaces:**
- Produces:
  - `export const PAID_FLAGS = ["ALLOW_PAID_SERVICES", "ALLOW_USAGE_OVERAGE", "ALLOW_PAID_AI_APIS", "ALLOW_PLAN_UPGRADES"]`
  - `export function isTruthy(value): boolean` — trim, then `/^(true|1|yes|on)$/i`
  - `export function evaluatePreflight(env, options): PreflightResult`
    - `options: { targetHost: string, allowedHosts: string[], projectedUsagePercent?: number, workersDev?: string }`
    - `PreflightResult = { allowed: boolean, blockers: string[], warnings: string[] }`
    - blocker codes (exact strings): `MISSING_TOKEN`, `MISSING_ACCOUNT_ID`, `BILLING_POLICY_NOT_FREE_ONLY`, `PAID_FLAG_ENABLED:<FLAG>`, `UNKNOWN_APP_ENV`, `HOST_NOT_ALLOWED`, `QUOTA_STOP`
    - warning codes: `WORKERS_DEV_ENABLED`, `QUOTA_WARNING`
  - `export function formatReport(env, options, result): string` — the seven mandatory fields
  - `export function main(argv): number` — exit 1 when `allowed` is false

- [ ] **Step 1: Write the failing test**

```js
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
  it.each(["true", "TRUE", "1", "yes", "On", " on "])("treats %s as true", (v) => {
    expect(isTruthy(v)).toBe(true);
  });
  it.each(["false", "0", "no", "", undefined])("treats %s as false", (v) => {
    expect(isTruthy(v)).toBe(false);
  });

  it("allows a fully declared zero-cost environment", () => {
    expect(evaluatePreflight(base, options)).toEqual({ allowed: true, blockers: [], warnings: [] });
  });

  it("blocks an absent and a non-free billing policy", () => {
    expect(evaluatePreflight({ ...base, BILLING_POLICY: "" }, options).blockers)
      .toContain("BILLING_POLICY_NOT_FREE_ONLY");
    expect(evaluatePreflight({ ...base, BILLING_POLICY: "paid" }, options).blockers)
      .toContain("BILLING_POLICY_NOT_FREE_ONLY");
  });

  it("blocks an uppercase truthy paid flag", () => {
    expect(evaluatePreflight({ ...base, ALLOW_PAID_SERVICES: "TRUE" }, options).blockers)
      .toContain("PAID_FLAG_ENABLED:ALLOW_PAID_SERVICES");
  });

  it("blocks missing credentials", () => {
    const { CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, ...rest } = base;
    expect(evaluatePreflight(rest, options).blockers).toEqual(
      expect.arrayContaining(["MISSING_TOKEN", "MISSING_ACCOUNT_ID"])
    );
  });

  it("blocks an unknown app env and a host outside the allowlist", () => {
    expect(evaluatePreflight({ ...base, APP_ENV: "prod" }, options).blockers).toContain("UNKNOWN_APP_ENV");
    expect(evaluatePreflight(base, { ...options, targetHost: "evil.example" }).blockers)
      .toContain("HOST_NOT_ALLOWED");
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
    expect(evaluatePreflight({ ...base, WORKERS_DEV: "true" }, options).warnings)
      .toContain("WORKERS_DEV_ENABLED");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run scripts/test/preflight-deploy.test.mjs`
Expected: FAIL — `Failed to resolve import "../preflight-deploy.mjs"`.

- [ ] **Step 3: Implement `scripts/preflight-deploy.mjs`**

Rules to implement exactly: `allowed` is `blockers.length === 0`; a quota estimate at or above 85 adds `QUOTA_STOP`, at or above 70 (and below 85) adds `QUOTA_WARNING`; `WORKERS_DEV_ENABLED` is a warning, never a blocker; all four `PAID_FLAGS` are checked with `isTruthy`; `APP_ENV` must be one of `development`, `test`, `production`; `targetHost` must be in `allowedHosts` (case-insensitive). `formatReport` prints: provider and plan, the $0 proof line, payment method, quota, overage behaviour, projected usage, stop mechanism — reading no secret values, only names and `present`/`absent`. `main` parses `--target-host`, `--allowed-hosts` (comma-separated), `--projected-usage`; prints the report; returns 0 or 1.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run scripts/test/preflight-deploy.test.mjs`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/preflight-deploy.mjs scripts/test/preflight-deploy.test.mjs
git commit -m "feat(deploy): gate deployments on the executable zero-cost preflight report"
```

---

### Task 2: Health checker

**Files:**
- Create: `scripts/health-check.mjs`
- Test: `scripts/test/health-check.test.mjs`

**Interfaces:**
- Produces: `export async function checkHealth({ url, timeoutMs = 5000, attempts = 3, retryDelayMs = 500, headers = {}, fetchImpl = fetch }): Promise<{ ok: boolean, status?: number, attempts: number, problems: string[] }>`
- Problem strings (exact): `HTTP <status>`, `content-type is not application/json`, `body is not valid JSON`, `status field is not ok`, `billingPolicy is not free_only`, `cache-control is not no-store`, `request failed: <message>`
- CLI: `main(argv)` reads `--url`, `--attempts`, `--timeout`; adds `CF-Access-Client-Id`/`CF-Access-Client-Secret` headers when `CF_ACCESS_CLIENT_ID`/`CF_ACCESS_CLIENT_SECRET` are set; returns 0/1.

- [ ] **Step 1: Write the failing test**

```js
import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { checkHealth } from "../health-check.mjs";

const servers = [];
const serve = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler);
    servers.push(server);
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}/healthz`));
  });

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

const healthy = (res) => {
  res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify({ status: "ok", billingPolicy: "free_only" }));
};

describe("checkHealth", () => {
  it("passes the real Worker payload", async () => {
    const url = await serve(healthy);
    expect(await checkHealth({ url, attempts: 1 })).toMatchObject({ ok: true, status: 200, problems: [] });
  });

  it("fails an HTML Access login page served with 200", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html>Sign in</html>");
    });
    const result = await checkHealth({ url, attempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.problems).toContain("content-type is not application/json");
  });

  it("fails a 200 payload reporting a paid policy", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ status: "ok", billingPolicy: "paid" }));
    });
    expect((await checkHealth({ url, attempts: 1 })).problems).toContain("billingPolicy is not free_only");
  });

  it("fails a 503 and reports the status", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(503, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ code: "BLOCKED_BY_ZERO_COST_POLICY" }));
    });
    const result = await checkHealth({ url, attempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.problems).toContain("HTTP 503");
  });

  it("retries a failing attempt and succeeds", async () => {
    let calls = 0;
    const url = await serve((req, res) => {
      calls += 1;
      if (calls === 1) {
        res.writeHead(500).end();
        return;
      }
      healthy(res);
    });
    const result = await checkHealth({ url, attempts: 2, retryDelayMs: 10 });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
  });

  it("fails instead of hanging when the endpoint never answers", async () => {
    const url = await serve(() => {});
    const result = await checkHealth({ url, attempts: 1, timeoutMs: 200 });
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain("request failed");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run scripts/test/health-check.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `scripts/health-check.mjs`**

Use `AbortSignal.timeout(timeoutMs)` per attempt; retry only when `attempts` remain, sleeping `retryDelayMs` between attempts; treat HTTP 200 plus exact-field agreement as the only success. Never print response bodies beyond the problem strings.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run scripts/test/health-check.test.mjs`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add scripts/health-check.mjs scripts/test/health-check.test.mjs
git commit -m "feat(deploy): verify a live worker with a strict zero-cost health check"
```

---

### Task 3: Production environment configuration

**Files:**
- Modify: `apps/api/wrangler.toml`
- Modify: `apps/api/package.json`
- Modify: `package.json`
- Test: covered by Task 4's dry-run step plus `scripts/test/workflows.test.mjs` (Task 5)

**Interfaces:**
- Consumes: nothing new.
- Produces: `npm run deploy:dry-run -w @raidan/api` (both environments), `npm run check:worker` (Task 4).

- [ ] **Step 1: Add the environments**

In `apps/api/wrangler.toml` keep the top-level block as the local default (`workers_dev = true`, `[vars] BILLING_POLICY = "free_only"`), and add:

```toml
[env.development]
name = "raidanstudio-api-development"
workers_dev = true

[env.development.vars]
BILLING_POLICY = "free_only"

[env.production]
name = "raidanstudio-api"
# Stays true only until the custom hostname + Access exist; the runbook turns it off
# and re-verifies. See docs/HOSTING.md.
workers_dev = true

[env.production.vars]
BILLING_POLICY = "free_only"
ALLOW_PAID_SERVICES = "false"
ALLOW_USAGE_OVERAGE = "false"
ALLOW_PAID_AI_APIS = "false"
ALLOW_PLAN_UPGRADES = "false"

# Enabled only by the runbook step "attach hostname", never before the origin is
# deployed and health-checked.
# [[env.production.routes]]
# pattern = "api.raidanstudio.com"
# custom_domain = true
```

- [ ] **Step 2: Add the scripts**

`apps/api/package.json`: `"deploy:dry-run": "wrangler deploy --dry-run --env production --outdir ../../.wrangler/dry-run"`.
Root `package.json`: `"check:worker": "node scripts/verify-worker-e2e.mjs"`, `"preflight": "node scripts/preflight-deploy.mjs"`, `"health": "node scripts/health-check.mjs"`.

- [ ] **Step 3: Verify both environments bundle without an account**

Run: `npm run deploy:dry-run -w @raidan/api` and `npx wrangler deploy --dry-run --env development --outdir ../../.wrangler/dry-run-dev` (cwd `apps/api`).
Expected: both print `--dry-run: exiting now.` after a `Total Upload` line and list `env.BILLING_POLICY ("free_only")`.

- [ ] **Step 4: Commit**

```bash
git add apps/api/wrangler.toml apps/api/package.json package.json
git commit -m "feat(deploy): declare development and production worker environments"
```

---

### Task 4: Local end-to-end runtime proof

**Files:**
- Create: `scripts/verify-worker-e2e.mjs`
- Test: `scripts/test/worker-e2e.test.mjs`

**Interfaces:**
- Produces:
  - `export async function runWorker({ port, billingPolicy, cwd }): Promise<{ stop(): Promise<void> }>` — spawns `wrangler dev --ip 127.0.0.1 --port <port> --var BILLING_POLICY:<billingPolicy>`, resolves once `/healthz` answers or rejects after 30 s.
  - `export async function verifyWorker(): Promise<{ healthy: boolean, failClosed: boolean }>`
  - `main()` returns 0 only when `healthy && failClosed`.
- Consumes: `checkHealth` from Task 2.

Verified before this plan was written: `wrangler dev` on this repo returns `200 {"status":"ok","service":"raidanstudio-api","billingPolicy":"free_only"}` and `--var BILLING_POLICY:paid` returns `503 {"code":"BLOCKED_BY_ZERO_COST_POLICY",...,"violations":["BILLING_POLICY"]}`.

- [ ] **Step 1: Write the failing test**

```js
import { describe, expect, it } from "vitest";
import { verifyWorker } from "../verify-worker-e2e.mjs";

describe("worker runtime", () => {
  it("serves health when free_only and refuses when paid", async () => {
    expect(await verifyWorker()).toEqual({ healthy: true, failClosed: true });
  }, 120_000);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run scripts/test/worker-e2e.test.mjs`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `scripts/verify-worker-e2e.mjs`**

Spawn with `child_process.spawn` using `node_modules/.bin/wrangler` resolved from the repository root, `env: { ...process.env, WRANGLER_SEND_METRICS: "false" }`, stdio ignored. Poll `http://127.0.0.1:<port>/healthz` every 500 ms for up to 30 s. Stop with `tree-kill` semantics: on Windows `taskkill /F /T /PID <pid>`, otherwise `process.kill(-pid)`. Pick a free port by listening on `:0` first, so parallel runs cannot collide. `verifyWorker` runs the healthy case (expect `ok: true`) and the paid case (expect `ok: false` with `HTTP 503`), each on its own port, and always stops both workers in a `finally`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run scripts/test/worker-e2e.test.mjs`
Expected: PASS, 1 test, under 60 s.

- [ ] **Step 5: Commit**

```bash
git add scripts/verify-worker-e2e.mjs scripts/test/worker-e2e.test.mjs
git commit -m "test(deploy): prove the worker serves and fails closed on a real runtime"
```

---

### Task 5: Manual deploy workflow

**Files:**
- Create: `.github/workflows/deploy.yml`
- Test: `scripts/test/workflows.test.mjs`
- Modify: `.github/workflows/ci.yml` (add the `worker-e2e` job)

**Interfaces:**
- Consumes: `npm run preflight`, `npm run deploy:dry-run`, `npm run health`.
- Produces: a `workflow_dispatch` job that no other event can trigger.

- [ ] **Step 1: Write the failing test**

```js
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

  it("runs the preflight before the deploy and the health check after", () => {
    const preflight = deploy.indexOf("npm run preflight");
    const deployStep = deploy.indexOf("wrangler deploy");
    const health = deploy.indexOf("npm run health");
    expect(preflight).toBeGreaterThan(-1);
    expect(deployStep).toBeGreaterThan(preflight);
    expect(health).toBeGreaterThan(deployStep);
  });

  it("keeps CI's gates", () => {
    expect(ci).toContain("npm run verify");
    expect(ci).toContain("check-no-secrets.mjs");
    expect(ci).toContain("worker-e2e");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run scripts/test/workflows.test.mjs`
Expected: FAIL — `ENOENT: .github/workflows/deploy.yml`.

- [ ] **Step 3: Implement `.github/workflows/deploy.yml`**

Triggers: `workflow_dispatch` with inputs `environment` (`choice`: `staging`, `production`) and `projected_usage_percent` (default `"0"`). `permissions: contents: read`. `concurrency: group: deploy-${{ inputs.environment }}`, `cancel-in-progress: false`. `jobs.deploy.environment: ${{ inputs.environment }}` so GitHub's required reviewers gate it; the job reads `secrets.CLOUDFLARE_API_TOKEN`, `secrets.CLOUDFLARE_ACCOUNT_ID`, and `vars.PUBLIC_API_URL`. Steps in order: checkout by ref name using the same SHA-256 pattern as `ci.yml`; `actions/setup-node@v7` with `.nvmrc` and npm cache; `npm ci`; `npm run verify`; `npm run preflight -- --target-host "$TARGET_HOST" --allowed-hosts "$TARGET_HOST" --projected-usage "${{ inputs.projected_usage_percent }}"`; `npm run deploy:dry-run -w @raidan/api`; `npx wrangler deploy --env "${{ inputs.environment }}"` (cwd `apps/api`); `npm run health -- --url "$PUBLIC_API_URL/healthz" --attempts 5`. Print no secret values. Add a comment stating the deployment is manual-only by design.

In `ci.yml`, add a `worker-e2e` job: same checkout and `npm ci`, then `npx vitest run scripts/test/worker-e2e.test.mjs`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run scripts/test/workflows.test.mjs` and `npm run verify`
Expected: PASS (4 workflow tests inside a green suite).

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/deploy.yml .github/workflows/ci.yml scripts/test/workflows.test.mjs
git commit -m "feat(ci): add a manual, approval-gated deploy pipeline with preflight and health check"
```

---

### Task 6: Hosting runbook and status

**Files:**
- Create: `docs/HOSTING.md`
- Modify: `docs/DEVELOPMENT.md` (link the runbook and the new scripts)
- Modify: `docs/EXECUTION-PLAN.md` (Phase 2 status line)

**Interfaces:**
- Consumes: the scripts and workflow from Tasks 1–5.
- Produces: the operator procedure that turns Phase 2 acceptance from "open" to "met".

- [ ] **Step 1: Write `docs/HOSTING.md`** — sections, in order:
  1. The filled pre-deploy gate table for Cloudflare Workers Free (and Pages/Access where used): provider, exact plan, $0 proof, payment-method requirement, quota, overage behaviour, projected usage, stop mechanism at 70/85.
  2. Ordered runbook, each step with its exact command and expected output: create token with least privilege (`Workers Scripts:Edit`, `Zone:Workers Routes:Edit`; Access permissions only if Access is automated), store secrets, dispatch the workflow, health-check on the `workers.dev` origin, attach `api.raidanstudio.com`, create the Access application (allow the owner's email + a service token), verify unauthenticated requests are refused, then set `workers_dev = false`, redeploy, re-verify.
  3. The temporary public window: why it exists, that it serves no data, and that it is closed in the same run.
  4. Cold start and availability: Workers Free limits, Access behaviour, and the explicit decision that Railway Free is **not** activated in Phase 2 because no service requires it (revisit in Phase 4).
  5. Quota monitoring: what to check, at what threshold to stop, and the exact place the numbers come from.
  6. What is verified and what is not, listing every acceptance item that still needs a live run.

- [ ] **Step 2: Update the two existing docs** — `docs/DEVELOPMENT.md` gains the three commands and a link to `docs/HOSTING.md`; `docs/EXECUTION-PLAN.md` Phase 2 gains a dated status line that says exactly what is implemented and what remains blocked on credentials.

- [ ] **Step 3: Verify**

Run: `node scripts/check-no-secrets.mjs` and `npm run verify`
Expected: exit 0 and a green suite. Then read `docs/HOSTING.md` and confirm every command in it exists in `package.json` or is a documented dashboard action.

- [ ] **Step 4: Commit**

```bash
git add docs/HOSTING.md docs/DEVELOPMENT.md docs/EXECUTION-PLAN.md
git commit -m "docs: add the free-hosting runbook and record phase 2 status"
```

---

## Deferred by decision (stated, not omitted)

- **Static UI.** Phase 2 lists "static UI" in the Cloudflare column. The plan delivers the hosting
  *mechanism* for it (custom hostname + Access + the same manual pipeline) but does not create a
  page, because the Arabic control center is a later phase and a placeholder page would add a
  second deploy surface with no user. If a placeholder is wanted now, it is one extra task:
  a Worker with `[assets]` serving one RTL page, deployed after the API in the same runbook.
- **Railway Free.** Not activated: no Phase 2 workload needs a sleeping service, and creating one
  to "have it ready" would add an idle origin and an extra quota to monitor. Revisit in Phase 4
  when an agent/API request workload exists (`docs/FREE-TIER-DEPLOYMENT.md` line 13).
- **Vercel.** Excluded outright; the plan touches no Vercel resource.

## Phase 2 completion boundary

Tasks 1–6 are implementable and verifiable **without any credential**. Phase 2's own acceptance
("deployment health checks succeed, Access private, usage under 70%") cannot be claimed until:

1. the owner creates the least-privilege Cloudflare token and stores it as GitHub environment
   secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) plus the `PUBLIC_API_URL` variable;
2. the owner approves the manual deploy run (the `environment` gate);
3. the runbook's health check and Access verification pass on the live hostname.

Until then the honest status is: pipeline built and locally proven; nothing deployed; no DNS change.

---

## Fix pass after independent review (2026-12-04)

An independent branch review re-graded every finding against the code and all were accepted. The
fixes change the *proof*, not the scope: no new resource, no deploy, no spend.

| Finding | Fix |
|---|---|
| **C1** A production dispatch could pass its health check against the development Worker | `DEPLOYMENT_ENV` is a per-environment binding, `/healthz` reports `environment`, and the health step passes `--expect-environment <dispatched env>`. The real-runtime e2e also asserts a wrong expectation is rejected. |
| **I2** The trigger guard was a two-key denylist | `scripts/test/workflows.test.mjs` parses the top-level `on:` block and requires exactly `workflow_dispatch`, rejecting eight automatic triggers, flow lists and scalars. |
| **I3/I5/M11** The paid-flag and `workers_dev` proof read the runner's environment, not the artifact | New `scripts/check-worker-vars.mjs` parses `apps/api/wrangler.toml` (a TOML subset; unreadable config is a blocker, never "safe") and enforces policy, explicit `false` paid flags in production, `DEPLOYMENT_ENV`, and a `workers_dev` warning. Runs in CI and in the deploy job before deploy. |
| **I4** One `PUBLIC_API_URL` could not serve two environments | Both environments declare `PUBLIC_API_URL` and `ALLOWED_API_HOSTS`; the preflight host must be on the declared list. |
| **I5/M8** `--allowed-hosts "$host"` compared the host with itself | Same fix: the host comes from `PUBLIC_API_URL`, the list from `ALLOWED_API_HOSTS`, and a missing list fails the step. |
| **M6** The ordering test only proved a substring order | It now anchors on `- name: Deploy`, requires a non-dry-run `wrangler deploy` in that step, and asserts the five step names are in order. |
| **M7** Transport failures printed only "fetch failed" | `messageOf` surfaces `cause.code` / AggregateError codes / `cause.message`, and an aborted body read is labelled a timeout. |
| **M9** A dispatch from a feature branch could request approval | The deploy job is `if: github.ref_name == 'main'`. |
| **M10** A failed `wrangler dev` boot reported only a timeout; a surviving `workerd` could leak | Boot output is kept in a bounded tail and printed on failure; `stopWorker` always tree-kills by pid with a timeout, even if the parent exited. |
| **M12** The existing Railway TXT at `api.raidanstudio.com` was unmentioned | The runbook states it does not conflict, and that a real conflict is stop-and-report, never delete. |
| **M13** Access credentials could be sent over plaintext http | `checkHealth` refuses `CF-Access-*` headers on a non-https URL and reports it. |

New/changed tests: `check-worker-vars.test.mjs` (12), `health-check.test.mjs` (11), `workflows.test.mjs`
(9), `worker-e2e.test.mjs` (1, own config). `npm run verify` is 108 tests across 9 files.

Still open and unchanged: the same three owner actions at the end of this document. Carried minor
limitation kept by design: `checkQuota` treats an unknown usage figure as `ok`, so the preflight is
a declared-number gate rather than a live meter (documented in `docs/HOSTING.md` §5).
