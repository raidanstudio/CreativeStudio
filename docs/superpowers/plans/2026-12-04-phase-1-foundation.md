# Phase 1 — Cloud Engineering Foundation Implementation Plan

> **Status (2026-12-04): implemented on branch `phase-1-foundation`, then hardened after an
> independent review.** Deltas from the text below, all covered by tests:
> `meteredBilling` was added to block per-token/per-request pricing (paid AI APIs);
> `evaluatePlan` denies by default when a field is absent (it accepts `Partial<PlanDescriptor>`);
> the runtime guard rejects an unset `BILLING_POLICY` and all four `ALLOW_*` flags;
> the API rejects unknown fields, non-JSON bodies, oversized bodies, and wrong methods;
> Node is pinned to `^22.12.0 || ^24.0.0 || >=26.0.0` (`.nvmrc` = 22);
> `wrangler` is a devDependency so `npm run dev -w @raidan/api` works;
> the secret scanner now covers `docs/`, connection strings, generic `*_KEY`, and has a self-test.
> `docs/DEVELOPMENT.md` is the operator-facing description.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the repository buildable and testable with an executable zero-cost policy gate, so no later phase can deploy a paid plan, trial-credit dependency, or billable overage without failing a test.

**Architecture:** An npm-workspaces monorepo. A dependency-free `@raidan/policy` package holds the pure decision logic for the mandatory pre-deploy gate in `docs/FREE-TIER-DEPLOYMENT.md` and the 70/85 quota thresholds in `docs/ARCHITECTURE.md`. A Cloudflare Worker app (`apps/api`) exposes that logic over HTTP and refuses to serve when the runtime environment is not `free_only`. GitHub Actions runs typecheck, lint, tests, and a tracked-secret scan. No cloud resource is created, no deployment runs.

**Tech Stack:** Node >= 20, TypeScript 5, Vitest, Hono (Worker routing), oxlint, GitHub Actions.

**Spec:** `docs/EXECUTION-PLAN.md` (Phase 1), `docs/FREE-TIER-DEPLOYMENT.md` (pre-deploy gate), `docs/ARCHITECTURE.md` (cost gate), `AGENTS.md` (constraints).

## Global Constraints

- Incremental spend is exactly USD 0. No paid dependency, no paid CI minute plan, no deployment.
- No cloud mutation in this phase: no DNS, no Workers/Pages deploy, no Supabase DDL, no resource creation.
- Never commit, log, or print a secret value. Variable names only.
- All new source is TypeScript, `strict`, ESM. Node built-ins only where a dependency adds nothing.
- Arabic is for operator-facing copy only; code, identifiers, tests, and commit messages stay English.
- Existing files (`README.md`, `AGENTS.md`, `docs/*`, `prompts/*`, `scripts/validate-env.mjs`, `infra/cloudflare/links-directory/*`) must keep working and stay untouched unless a task names them.

## Review Focus

Behaviors this plan must pin, most likely to bite an operator first:

1. An offer that is described vaguely or not at all must be **blocked**, never allowed by omission (default-deny).
2. Usage exactly at 70% / 85% / above 100% must warn, stop, and stop respectively — boundary, not "greater than".
3. A provider that requires a payment method but cannot auto-bill (e.g. a card-on-file free plan) must be allowed **with a warning**, not blocked and not silently allowed.
4. A worker started with a non-`free_only` environment must refuse traffic instead of serving a policy engine that contradicts its own configuration.
5. A tracked file containing a credential-shaped value must fail CI before review, not after deploy.

---

### Task 1: Workspace scaffold and verification commands

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.oxlintrc.json`
- Modify: `.gitignore` (append `.wrangler/`, `*.tsbuildinfo`)
- Create: `packages/policy/package.json`
- Create: `packages/policy/src/index.ts`
- Test: `packages/policy/test/smoke.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `npm run typecheck`, `npm run lint`, `npm test`, `npm run verify`; package name `@raidan/policy` exported from `packages/policy/src/index.ts`.

- [ ] **Step 1: Create `packages/policy/package.json`**

```json
{
  "name": "@raidan/policy",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "test": "vitest run" }
}
```

- [ ] **Step 2: Create the placeholder module `packages/policy/src/index.ts`**

`export const POLICY_VERSION = "0.1.0";`

- [ ] **Step 3: Write the failing smoke test `packages/policy/test/smoke.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { POLICY_VERSION } from "../src/index.ts";

describe("workspace", () => {
  it("exposes the policy package version", () => {
    expect(POLICY_VERSION).toBe("0.1.0");
  });
});
```

- [ ] **Step 4: Create `package.json` at the repo root** with `"private": true`, `"type": "module"`, `"workspaces": ["apps/*", "packages/*"]`, `"engines": { "node": ">=20" }`, and scripts `typecheck`: `tsc --noEmit`, `lint`: `oxlint --deny-warnings apps packages scripts`, `test`: `vitest run`, `verify`: `npm run typecheck && npm run lint && npm test`, `check:env`: `node scripts/validate-env.mjs`. Dev dependencies: `typescript`, `vitest`, `oxlint`, `@types/node`.

- [ ] **Step 5: Create `tsconfig.json`** with `target`/`lib` `ES2022` + `DOM`, `module` `ESNext`, `moduleResolution` `Bundler`, `strict`, `noUncheckedIndexedAccess`, `noEmit`, `skipLibCheck`, `types: ["node"]`, and `include` covering `apps/**/*.ts`, `packages/**/*.ts`, `vitest.config.ts`, `scripts/**/*.mjs` excluded.

- [ ] **Step 6: Create `vitest.config.ts`** with `test.include: ["packages/**/test/**/*.test.ts", "apps/**/test/**/*.test.ts"]` and `test.environment: "node"`.

- [ ] **Step 7: Create `.oxlintrc.json`** with `{ "categories": { "correctness": "error", "suspicious": "warn" } }`.

- [ ] **Step 8: Append `.wrangler/` and `*.tsbuildinfo` to `.gitignore`.**

- [ ] **Step 9: Install and run**

Run: `npm install`
Run: `npm run verify`
Expected: typecheck passes, oxlint reports no errors, 1 test passes.

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts .oxlintrc.json .gitignore packages/policy
git commit -m "chore: add npm workspace scaffold with typecheck, lint and test commands"
```

---

### Task 2: Free-tier decision engine

**Files:**
- Create: `packages/policy/src/types.ts`, `packages/policy/src/evaluate.ts`
- Modify: `packages/policy/src/index.ts`
- Test: `packages/policy/test/evaluate.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type PlanDescriptor = { provider: string; plan: string; monthlyCostUsd: number; recurringFree: boolean; trialCreditDependent: boolean; paymentMethodRequired: boolean; overageBillable: boolean; usagePercent?: number }`
  - `type ReasonCode = "PAID_PLAN" | "MISSING_OFFER_IDENTITY" | "NOT_RECURRING_FREE" | "TRIAL_CREDIT_DEPENDENCY" | "BILLABLE_OVERAGE" | "QUOTA_STOP_THRESHOLD" | "QUOTA_WARNING_THRESHOLD" | "PAYMENT_METHOD_ON_FILE"`
  - `type Decision = { allowed: boolean; code: "ALLOWED" | "BLOCKED_BY_ZERO_COST_POLICY"; reasons: ReasonCode[] }`
  - `evaluatePlan(descriptor: PlanDescriptor): Decision`

- [ ] **Step 1: Write the failing test `packages/policy/test/evaluate.test.ts`**

Cover exactly these cases with an `allowed()` helper building a compliant descriptor (`provider: "cloudflare"`, `plan: "workers-free"`, `monthlyCostUsd: 0`, `recurringFree: true`, `trialCreditDependent: false`, `paymentMethodRequired: false`, `overageBillable: false`):

```ts
it("allows a compliant recurring-free offer", () => { /* code ALLOWED, allowed true, reasons [] */ });
it("blocks any non-zero monthly cost with PAID_PLAN", () => { /* monthlyCostUsd: 5 */ });
it("blocks an empty provider or plan with MISSING_OFFER_IDENTITY", () => { /* plan: "  " */ });
it("blocks an offer that is not recurring free with NOT_RECURRING_FREE", () => { /* recurringFree: false */ });
it("blocks trial-credit dependency", () => { /* trialCreditDependent: true */ });
it("blocks billable overage even when the plan is free", () => { /* overageBillable: true */ });
it("blocks at 85 percent usage and above", () => { /* usagePercent: 85 and 100 */ });
it("warns at 70 percent without blocking", () => { /* usagePercent: 70 → allowed true, reasons ["QUOTA_WARNING_THRESHOLD"] */ });
it("does not warn below 70 percent", () => { /* usagePercent: 69.9 → reasons [] */ });
it("warns but allows a free plan that requires a payment method", () => { /* paymentMethodRequired: true */ });
it("reports every violated rule, not the first", () => { /* paid + trial + overage → all three codes, in declaration order */ });
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx vitest run packages/policy/test/evaluate.test.ts`
Expected: FAIL — `evaluatePlan` is not exported.

- [ ] **Step 3: Implement `packages/policy/src/types.ts`** with the exact types above, and `packages/policy/src/evaluate.ts` exporting `evaluatePlan`.

Rules, evaluated in this order into `reasons` (no early return): non-zero `monthlyCostUsd` → `PAID_PLAN`; blank `provider` or `plan` → `MISSING_OFFER_IDENTITY`; `!recurringFree` → `NOT_RECURRING_FREE`; `trialCreditDependent` → `TRIAL_CREDIT_DEPENDENCY`; `overageBillable` → `BILLABLE_OVERAGE`; `usagePercent >= 85` → `QUOTA_STOP_THRESHOLD`; else `usagePercent >= 70` → `QUOTA_WARNING_THRESHOLD`; `paymentMethodRequired` → `PAYMENT_METHOD_ON_FILE`. `allowed` is true only when every reason is a `QUOTA_WARNING_THRESHOLD` or `PAYMENT_METHOD_ON_FILE`; `code` is `ALLOWED` or `BLOCKED_BY_ZERO_COST_POLICY` accordingly. Export the new symbols from `packages/policy/src/index.ts` and keep `POLICY_VERSION`.

- [ ] **Step 4: Run the suite**

Run: `npx vitest run packages/policy/test`
Expected: PASS (11 cases).

- [ ] **Step 5: Commit**

```bash
git add packages/policy
git commit -m "feat(policy): add default-deny free-tier decision engine"
```

---

### Task 3: Quota guard and assertion helper

**Files:**
- Create: `packages/policy/src/quota.ts`, `packages/policy/src/errors.ts`
- Modify: `packages/policy/src/index.ts`
- Test: `packages/policy/test/quota.test.ts`

**Interfaces:**
- Consumes: `PlanDescriptor`, `Decision`, `evaluatePlan` from Task 2.
- Produces:
  - `const QUOTA_WARNING_PERCENT = 70; const QUOTA_STOP_PERCENT = 85;`
  - `type QuotaLevel = "ok" | "warn" | "stop"`
  - `checkQuota(usagePercent: number, thresholds?: { warnPercent?: number; stopPercent?: number }): { level: QuotaLevel; usagePercent: number }`
  - `class ZeroCostPolicyError extends Error { readonly decision: Decision; readonly code: "BLOCKED_BY_ZERO_COST_POLICY" }`
  - `assertZeroCost(descriptor: PlanDescriptor): Decision` — returns the decision when allowed, throws `ZeroCostPolicyError` otherwise.

- [ ] **Step 1: Write the failing test `packages/policy/test/quota.test.ts`**

```ts
it("returns ok below the warning threshold", () => { /* checkQuota(0).level === "ok" */ });
it("returns warn at exactly 70", () => { /* 70 → "warn" */ });
it("returns stop at exactly 85", () => { /* 85 → "stop" */ });
it("returns stop above 100", () => { /* 140 → "stop" */ });
it("honours custom thresholds", () => { /* checkQuota(50, { warnPercent: 40, stopPercent: 60 }) → "warn" */ });
it("throws ZeroCostPolicyError carrying the blocked decision", () => { /* overageBillable: true → expect(() => assertZeroCost(d)).toThrow(ZeroCostPolicyError); error.decision.reasons contains "BILLABLE_OVERAGE" */ });
it("returns the decision when the offer is compliant", () => { /* assertZeroCost(allowed) → decision.allowed === true */ });
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx vitest run packages/policy/test/quota.test.ts`
Expected: FAIL — `checkQuota` is not exported.

- [ ] **Step 3: Implement `quota.ts` and `errors.ts`** per the signatures, re-exporting from `index.ts`. `checkQuota` treats a non-finite or negative input as `0` (never as `stop`) so a missing measurement cannot silence a provider.

- [ ] **Step 4: Run the suite**

Run: `npm test`
Expected: PASS (18 cases total).

- [ ] **Step 5: Commit**

```bash
git add packages/policy
git commit -m "feat(policy): add quota guard thresholds and zero-cost assertion"
```

---

### Task 4: Worker API exposing the gate

**Files:**
- Create: `apps/api/package.json`, `apps/api/wrangler.toml`, `apps/api/src/app.ts`, `apps/api/src/parse.ts`, `apps/api/src/index.ts`
- Test: `apps/api/test/app.test.ts`

**Interfaces:**
- Consumes: `@raidan/policy` (`evaluatePlan`, `PlanDescriptor`, `QUOTA_WARNING_PERCENT`, `QUOTA_STOP_PERCENT`).
- Produces: a Hono app exported as `app` from `apps/api/src/app.ts`; routes `GET /healthz`, `GET /api/v1/policy/budget`, `POST /api/v1/policy/evaluate`; `parsePlanDescriptor(input: unknown): { ok: true; value: PlanDescriptor } | { ok: false; errors: string[] }`.

- [ ] **Step 1: Write the failing test `apps/api/test/app.test.ts`** using `app.request(...)`

```ts
it("reports health with the billing policy", () => { /* GET /healthz → 200, body.status "ok", body.service "raidanstudio-api", body.billingPolicy "free_only" */ });
it("publishes the quota thresholds", () => { /* GET /api/v1/policy/budget → 200, warnPercent 70, stopPercent 85 */ });
it("evaluates a compliant offer", () => { /* POST /api/v1/policy/evaluate with compliant body → 200, allowed true, code "ALLOWED" */ });
it("rejects a billable-overage offer", () => { /* overageBillable true → 200, allowed false, code "BLOCKED_BY_ZERO_COST_POLICY", reasons ["BILLABLE_OVERAGE"] */ });
it("rejects malformed JSON with 400 and does not throw", () => { /* body "{", headers content-type application/json */ });
it("rejects a body missing provider with 400 and names the field", () => { /* errors includes "provider" */ });
it("refuses to serve when the environment allows paid services", () => { /* app.request("/healthz", {}, { ALLOW_PAID_SERVICES: "true" }) → 503, code "BLOCKED_BY_ZERO_COST_POLICY" */ });
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npx vitest run apps/api/test/app.test.ts`
Expected: FAIL — cannot resolve `apps/api/src/app.ts`.

- [ ] **Step 3: Implement `apps/api/src/parse.ts`** — a hand-written validator over `unknown`; `monthlyCostUsd` must be a finite number `>= 0`, every boolean field must be a boolean, `usagePercent` optional finite `>= 0`, `provider`/`plan` non-empty strings after trim. Collect all errors; never throw.

- [ ] **Step 4: Implement `apps/api/src/app.ts`**

`export const app = new Hono<{ Bindings: Env }>()` where `Env = { BILLING_POLICY?: string; ALLOW_PAID_SERVICES?: string }`. Middleware runs on every route except `/healthz`: if `c.env.BILLING_POLICY !== "free_only"` or `c.env.ALLOW_PAID_SERVICES === "true"`, return 503 `{ code: "BLOCKED_BY_ZERO_COST_POLICY", message: "Runtime is not configured for zero-cost operation." }`. `/healthz` reports `billingPolicy: c.env.BILLING_POLICY ?? "free_only"` so an operator can see the misconfiguration. Responses set `Content-Type: application/json; charset=utf-8` and `Cache-Control: no-store`.

- [ ] **Step 5: Implement `apps/api/src/index.ts`** as `export default app;`, `apps/api/wrangler.toml` with `name = "raidanstudio-api"`, `main = "src/index.ts"`, `compatibility_date = "2026-12-04"`, `workers_dev = false`, no bindings, and `apps/api/package.json` depending on `hono` and `@raidan/policy` (`"*"`, workspace-resolved).

- [ ] **Step 6: Run the suite and typecheck**

Run: `npm install && npm run verify`
Expected: PASS, 25 tests total.

- [ ] **Step 7: Commit**

```bash
git add apps/api package.json package-lock.json
git commit -m "feat(api): expose the free-tier gate behind a runtime-free-only guard"
```

---

### Task 5: CI with a tracked-secret scan

**Files:**
- Create: `scripts/check-no-secrets.mjs`
- Create: `.github/workflows/ci.yml`
- Test: manual run of the script (Step 2) plus the CI run

**Interfaces:**
- Consumes: nothing.
- Produces: `node scripts/check-no-secrets.mjs` exiting `0` when clean and `1` listing offending paths (never values).

- [ ] **Step 1: Implement `scripts/check-no-secrets.mjs`**

Walk tracked files with `git ls-files` (skip `node_modules`, `*.lock`, `docs/**`, `prompts/**`), and fail when any line matches: `-----BEGIN [A-Z ]*PRIVATE KEY-----`, `github_pat_[A-Za-z0-9_]{20,}`, `ghp_[A-Za-z0-9]{20,}`, `sk-[A-Za-z0-9]{20,}`, `eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.`, or an assignment of a non-placeholder value to a name ending in `_SECRET|_TOKEN|_KEY|PASSWORD` (a value counts as a placeholder only when it is empty or contains `SET_ME`). Print `path:line` and the matched rule name only.

- [ ] **Step 2: Run it against the current tree**

Run: `node scripts/check-no-secrets.mjs`
Expected: exit `0`. If it reports a file, inspect that file — do not add an exception for a real value.

- [ ] **Step 3: Create `.github/workflows/ci.yml`**

```yaml
name: ci
on: { push: { branches: [main, "phase-*"] }, pull_request: {} }
permissions: { contents: read }
concurrency: { group: "ci-${{ github.ref }}", cancel-in-progress: true }
jobs:
  verify:
    runs-on: ubuntu-latest
    steps: checkout → setup-node 22 with cache npm → npm ci → npm run typecheck → npm run lint → npm test
  secret-scan:
    runs-on: ubuntu-latest
    steps: checkout (fetch-depth 0) → setup-node 22 → node scripts/check-no-secrets.mjs
```

No deploy job, no secrets, no paid action.

- [ ] **Step 4: Commit**

```bash
git add scripts/check-no-secrets.mjs .github/workflows/ci.yml
git commit -m "ci: verify typecheck, lint, tests and tracked secrets"
```

---

### Task 6: Operator documentation

**Files:**
- Create: `docs/DEVELOPMENT.md`
- Modify: `docs/EXECUTION-PLAN.md` (add a Phase 1 status line only)

**Interfaces:**
- Consumes: the commands from Tasks 1–5.
- Produces: nothing executable.

- [ ] **Step 1: Write `docs/DEVELOPMENT.md`** — where the repo may be cloned (not `D:\CreativeStudio`), `npm install` / `npm run verify` / `node scripts/check-no-secrets.mjs`, the workspace layout, the rule that no deploy runs before Phase 2 approval, and the runtime guard contract (`BILLING_POLICY=free_only`).

- [ ] **Step 2: Add one line to `docs/EXECUTION-PLAN.md` under Phase 1**: acceptance now enforced by `npm run verify`, `scripts/check-no-secrets.mjs`, and `apps/api` runtime guard; no cloud resource created.

- [ ] **Step 3: Verify docs render as valid Markdown and no secret appears**

Run: `node scripts/check-no-secrets.mjs && npm run verify`
Expected: both pass.

- [ ] **Step 4: Commit**

```bash
git add docs/DEVELOPMENT.md docs/EXECUTION-PLAN.md
git commit -m "docs: document the Phase 1 engineering workflow"
```

---

## Self-Review

- Spec coverage: build+test (Tasks 1–4, 6), no secrets in Git (Task 5), policy test blocking paid plan/overage/paid API (Tasks 2–4). Environment separation is represented by `APP_ENV`/`BILLING_POLICY` handling in Task 4 and documented in Task 6; a full dev/test/prod matrix belongs to Phase 2 when a deployment exists.
- Out of scope, deliberately: Supabase schema, Workers deploys, UI, MCP/A2A, local sync bridge.
- Rollback: every commit is additive; `git revert` of the six commits returns the repository to docs-only with no cloud change.
- Cost: dependencies are open source, CI runs on GitHub's included free allowance, nothing is deployed.
