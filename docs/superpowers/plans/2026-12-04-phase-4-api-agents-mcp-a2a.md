# Phase 4 — API, agents, MCP & A2A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the platform a real, authenticated, rate-limited, audited edge API with an agent registry, capability routing, MCP tools and A2A task acceptance — all runnable and provable without a cloud call.

**Architecture:** Three framework-free packages (`@raidan/auth`, `@raidan/agents`, `@raidan/resilience`) hold the logic; `@raidan/domain` gains the audit record shape. The Hono worker becomes a composition root: zero-cost gate → quota gate → rate limit → JWT auth → scope → handler → audit. No database, no KV, no new binding: the project store is an injected interface, unconfigured in production until the owner applies Phase 3.

**Tech Stack:** TypeScript 7 (strict, `exactOptionalPropertyTypes`), Hono 4, WebCrypto (`crypto.subtle`) for JWT verification, Vitest 5, Cloudflare Workers Free.

**Spec:** `docs/EXECUTION-PLAN.md` Phase 4, `docs/SECURITY.md`, `docs/INTEGRATIONS.md` (connection types), `docs/ARCHITECTURE.md` (cost gate).

## Global Constraints

- Incremental spend is exactly USD 0. No paid API, no paid model, no binding that can bill.
- No cloud mutation, no deploy, no DNS change, no secret added or read. `AUTH_SECRET` is only ever a variable name in docs.
- Never log, echo, or persist a token, signature, or secret. Audit records carry actor ids, never credentials.
- Default deny: absent configuration fails closed (503), absent scope fails closed (403), MCP write tools denied without `mcp:write`.
- MCP tools are read-only by default (`docs/SECURITY.md`); a write tool must prove the scope gate.
- No always-on worker, no polling loop, no persistent WebSocket.
- Windows PowerShell shell; files use LF on disk, CRLF in the working copy — no regex may assume one.
- Every new behavior gets a test that tries to break it.

## Review Focus

1. **Algorithm confusion.** A token whose header says `alg: none`, or `alg: RS256` verified against the HS256 secret, must be rejected — a decoder that trusts claims before verifying is the classic hole.
2. **Claim shapes.** Supabase sends `aud` as a string or array and `scope` as a space-delimited string; both must normalize, and an unreadable scope must grant nothing rather than everything.
3. **Clock boundaries.** `exp` exactly now, `nbf` a few seconds ahead, and a token with no `exp` must not flap between accepted and rejected.
4. **Non-idempotent retry.** A failed POST must not be retried into a duplicate effect; `retry()` must refuse when the caller says the operation is not idempotent.
5. **Readiness honesty.** `/readyz` must report 503 when auth is unconfigured, because otherwise a green probe hides an API that rejects every real request.

---

### Task 1: `@raidan/auth` — verify, scope, replay

**Files:**
- Create: `packages/auth/package.json`, `packages/auth/src/types.ts`, `packages/auth/src/jwt.ts`, `packages/auth/src/scopes.ts`, `packages/auth/src/replay.ts`, `packages/auth/src/index.ts`
- Test: `packages/auth/test/jwt.test.ts`, `packages/auth/test/scopes.test.ts`, `packages/auth/test/replay.test.ts`

**Interfaces:**
- Produces:
  - `verifyJwt(token: string, options: VerifyOptions): Promise<VerifyResult>`
  - `hasScope(actor: Actor, required: string): boolean`
  - `missingScopes(actor: Actor, required: readonly string[]): string[]`
  - `class InMemoryReplayGuard { claim(jti: string, expiresAtSec: number, nowMs: number): boolean }`
  - `type Actor = { subject: string; tenantId: string | null; scopes: string[]; tokenId: string | null; expiresAt: number }`
  - `type AuthFailureCode = "MALFORMED_TOKEN" | "UNSUPPORTED_ALGORITHM" | "UNKNOWN_KEY" | "BAD_SIGNATURE" | "TOKEN_EXPIRED" | "TOKEN_NOT_YET_VALID" | "WRONG_ISSUER" | "WRONG_AUDIENCE" | "MISSING_SUBJECT" | "MISSING_EXPIRY"`
  - `type VerifyResult = { ok: true; actor: Actor } | { ok: false; code: AuthFailureCode }`

- [ ] **Step 1: Write the failing verification tests**

Cases (names are the assertions):
`rejects a token with alg none`, `rejects an unsigned token`, `rejects RS256 header against an HS256 secret`, `rejects a tampered payload`, `rejects an expired token beyond skew`, `accepts a token inside the skew window`, `rejects a token that is not yet valid`, `rejects a token with no exp`, `rejects the wrong issuer`, `rejects a token whose aud array omits the expected audience`, `accepts an aud array that contains it`, `rejects a missing sub`, `normalizes a space-delimited scope string`, `reads tenant_id from app_metadata`.

Mint fixtures with `crypto.subtle` in the test (`hmacKey`, `signHs256`) — never a hard-coded token, and never a token that outlives the test.

- [ ] **Step 2: Run the tests and watch them fail**

Run: `npx vitest run packages/auth`
Expected: FAIL — cannot resolve `../src/jwt.ts`.

- [ ] **Step 3: Implement `jwt.ts`**

Parse three base64url segments with guarded JSON; allow only `HS256 | RS256 | ES256`; pick the key from `options.secret` (HS256) or `options.keys[kid]` (asymmetric); verify with `crypto.subtle.verify`; then check `iss`, `aud`, `sub`, `exp`, `nbf` with `clockSkewSeconds` (default 60); return an `Actor` with normalized scopes. Any parse failure is `MALFORMED_TOKEN`, never a throw.

- [ ] **Step 4: Implement `scopes.ts` and `replay.ts`, then re-run**

`hasScope` matches exact, `*`, and a `<prefix>:*` wildcard; an empty requirement passes. `InMemoryReplayGuard.claim` returns `false` for a seen unexpired `jti`, prunes expired entries on each call, and caps entries (evict oldest) so a token flood cannot grow memory without bound.

- [ ] **Step 5: Run the suite and commit**

Run: `npx vitest run packages/auth`
Expected: PASS, 3 files.

```bash
git add packages/auth
git commit -m "feat(auth): verify Supabase JWTs, enforce scopes, refuse replay"
```

---

### Task 2: `@raidan/agents` — registry, capability routing, A2A envelope

**Files:**
- Create: `packages/agents/package.json`, `packages/agents/src/types.ts`, `packages/agents/src/registry.ts`, `packages/agents/src/route.ts`, `packages/agents/src/a2a.ts`, `packages/agents/src/index.ts`
- Test: `packages/agents/test/registry.test.ts`, `packages/agents/test/route.test.ts`, `packages/agents/test/a2a.test.ts`

**Interfaces:**
- Produces:
  - `type AgentDescriptor = { id: string; name: string; kind: "cloud" | "local" | "human"; status: "active" | "disabled" | "unhealthy"; costModel: "free_only" | "paid"; capabilities: string[] }`
  - `createRegistry(input: unknown): { ok: true; agents: AgentDescriptor[] } | { ok: false; errors: string[] }`
  - `routeTask(agents: readonly AgentDescriptor[], request: { capability: string }): RouteResult`
  - `type RouteResult = { ok: true; agent: AgentDescriptor } | { ok: false; reason: "NO_AGENT_FOR_CAPABILITY" | "ALL_AGENTS_UNAVAILABLE" | "PAID_PROVIDER_BLOCKED" }`
  - `validateA2AEnvelope(envelope: unknown, agents: readonly AgentDescriptor[]): A2AResult`

- [ ] **Step 1: Write the failing tests**

Registry: `rejects a duplicate id`, `rejects an empty capability list`, `rejects an unknown costModel`, `accepts a well-formed descriptor and freezes it`.
Routing: `routes to the free active agent when a paid one also matches`, `refuses when the only capable agent is paid` (expect `PAID_PROVIDER_BLOCKED`), `refuses a disabled agent`, `refuses an unhealthy agent`, `refuses an unknown capability`, `is deterministic when two agents tie` (sort by id).
A2A: `rejects an envelope missing taskId`, `rejects an unknown target`, `rejects a capability the target does not declare`, `accepts a valid envelope`, `refuses when the target is paid`.

- [ ] **Step 2: Run and watch them fail**

Run: `npx vitest run packages/agents`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement registry and routing**

`createRegistry` validates shape and returns errors rather than throwing; it does not silently drop a bad entry. `routeTask` filters by capability, then drops `paid` (recording `PAID_PROVIDER_BLOCKED` if that was the only obstacle), then drops non-`active`, then picks the lowest `id` — a stable choice, not insertion order.

- [ ] **Step 4: Implement `a2a.ts`, run the suite, commit**

An envelope is `{ taskId: string; from: string; to: string; capability: string; input: unknown }`; `input` is capped at 32 KiB of JSON so an A2A call cannot smuggle a payload the API will later buffer.

```bash
git add packages/agents
git commit -m "feat(agents): capability registry, deterministic routing and A2A envelope"
```

---

### Task 3: `@raidan/resilience` — bounded retry and rate limiting

**Files:**
- Create: `packages/resilience/package.json`, `packages/resilience/src/retry.ts`, `packages/resilience/src/rate-limit.ts`, `packages/resilience/src/index.ts`
- Test: `packages/resilience/test/retry.test.ts`, `packages/resilience/test/rate-limit.test.ts`

**Interfaces:**
- Produces:
  - `retry<T>(operation: (attempt: number) => Promise<T>, options?: RetryOptions): Promise<RetryResult<T>>`
  - `parseRetryAfter(header: string | null, nowMs: number): number | null`
  - `class FixedWindowLimiter { constructor(options: { limit: number; windowMs: number; maxKeys?: number }); check(key: string, nowMs?: number): RateLimitDecision }`
  - `type RateLimitDecision = { allowed: boolean; limit: number; remaining: number; resetAt: number; retryAfterSeconds: number }`

- [ ] **Step 1: Write the failing retry tests**

`does not retry a non-idempotent operation`, `retries a 503 and succeeds on the second attempt`, `does not retry a 400`, `honours Retry-After seconds`, `honours Retry-After as an HTTP date`, `caps the delay at maxDelayMs`, `stops when the budget would be exceeded` (expect `exhausted: "budget"`), `reports the attempt count`, `rejects attempts below one`. Inject `now`, `sleep`, and `random` — no real timers.

- [ ] **Step 2: Write the failing limiter tests**

`allows up to the limit then refuses`, `reports retryAfterSeconds until the window resets`, `starts a fresh window after windowMs`, `evicts the oldest keys past maxKeys`, `keys are independent`.

- [ ] **Step 3: Implement both, run, commit**

Backoff is `min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1))` plus ≤20% jitter; `Retry-After` overrides the computed delay and is clamped to `maxDelayMs`. Default retryability is 5xx, 429, and connection-reset/timeout codes only.

```bash
git add packages/resilience
git commit -m "feat(resilience): bounded idempotent retry and fixed-window rate limit"
```

---

### Task 4: `@raidan/domain` — audit record

**Files:**
- Create: `packages/domain/src/audit.ts`
- Modify: `packages/domain/src/index.ts`
- Test: `packages/domain/test/audit.test.ts`

**Interfaces:**
- Produces: `createAuditRecord(input: AuditInput): AuditRecord` and `type AuditRecord = { at: string; actorId: string | null; tenantId: string | null; action: string; outcome: "allowed" | "denied" | "error"; targetKind: string | null; targetId: string | null; correlationId: string; detail: Record<string, unknown> }`

- [ ] **Step 1: Write the failing tests**

`redacts authorization, token, secret, password and apiKey keys at any depth`, `keeps non-sensitive detail`, `never emits a value for a redacted key` (expect the literal `"[redacted]"`), `stamps an ISO timestamp from the injected clock`.

- [ ] **Step 2: Implement, export from `index.ts`, run, commit**

```bash
git add packages/domain
git commit -m "feat(domain): redacting audit record"
```

---

### Task 5: API composition — readiness, auth, quota, rate limit, audit

**Files:**
- Modify: `apps/api/src/app.ts`, `apps/api/src/index.ts`, `apps/api/package.json`
- Create: `apps/api/src/auth.ts`, `apps/api/src/agents.ts`, `apps/api/src/mcp.ts`, `apps/api/src/store.ts`
- Test: `apps/api/test/app.test.ts` (keep every existing case), `apps/api/test/auth.test.ts`, `apps/api/test/mcp.test.ts`

**Interfaces:**
- Consumes: Task 1–4 exports.
- Produces: `createApp(options?: AppOptions): Hono<{ Bindings: Env }>`; `export const app = createApp()` stays the default export so `src/index.ts` is unchanged.
  - `type AppOptions = { agents?: AgentDescriptor[]; limiter?: FixedWindowLimiter; audit?: AuditSink; store?: ProjectStore; now?: () => number }`
  - `type AuditSink = { record(event: AuditRecord): void }`
  - `type ProjectStore = { get(tenantId: string, projectId: string): Promise<Project | null>; advance(tenantId: string, projectId: string, stage: Stage): Promise<{ ok: true } | { ok: false; code: string }> }`

- [ ] **Step 1: Add the readiness tests**

`readyz is 200 when policy, auth and registry are configured`; `readyz is 503 and names auth when AUTH_SECRET and AUTH_JWKS are both absent`; `readyz is 503 when the issuer is missing`; `readyz is 503 when the registry is empty`; `readyz reports a failing policy check`.

- [ ] **Step 2: Add the auth and quota tests**

`protected route without a bearer token is 401 UNAUTHENTICATED`; `a token for another issuer is 401 with reason WRONG_ISSUER`; `a valid token without the required scope is 403 SCOPE_REQUIRED naming it`; `an expired token is 401 TOKEN_EXPIRED`; `auth unconfigured on a protected route is 503 AUTH_NOT_CONFIGURED`; `quota stop refuses a mutating route with 503 QUOTA_STOP while a read still succeeds`; `quota warn adds X-Quota-Level: warn`; `a repeated jti is 401 TOKEN_REPLAYED`.

- [ ] **Step 3: Implement middleware order and the registry routes**

`GET /api/v1/agents` (`agents:read`) returns the registry; `POST /api/v1/agents/route` (`agents:route`) returns `{ routed: true, agent }` or 409 `NO_CAPABLE_AGENT` with the reason. Extend the 405 list. Audit every protected request exactly once, in a `finally`, with the outcome — including denials.

- [ ] **Step 4: Add MCP tests, then implement `mcp.ts`**

`initialize returns protocolVersion and serverInfo`; `tools/list marks studio.workflow.advance as write`; `tools/call without mcp:write on the write tool is a JSON-RPC error SCOPE_REQUIRED`; `tools/call on a read tool succeeds`; `tools/call for an unknown tool is -32602`; `a batch array is -32600`; `advance without a store is 503 STORE_NOT_CONFIGURED`; `advance that the domain refuses returns the transition code`.

- [ ] **Step 5: Add A2A route and tests**

`POST /a2a/tasks` (`a2a:invoke`) validates the envelope, requires the audience to match the target agent, and returns `{ accepted: true, taskId, correlationId }` — acceptance only, no background execution.

- [ ] **Step 6: Run the whole suite and commit**

Run: `npm run verify`
Expected: PASS, all files, zero lint warnings.

```bash
git add apps/api
git commit -m "feat(api): authenticated edge with readiness, quotas, MCP tools and A2A acceptance"
```

---

### Task 6: Ship-time configuration and the artifact gate

**Files:**
- Modify: `apps/api/wrangler.toml`, `scripts/check-worker-vars.mjs`, `scripts/test/check-worker-vars.test.mjs`, `.env.example`
- Test: `scripts/test/check-worker-vars.test.mjs`

- [ ] **Step 1: Write the failing gate tests**

`blocks a non-https AUTH_ISSUER`; `blocks a missing AUTH_AUDIENCE`; `blocks RATE_LIMIT_PER_MINUTE of 0`; `blocks QUOTA_USAGE_PERCENT above 100`; `accepts the committed production block`.

- [ ] **Step 2: Implement the checks, add the vars, run, commit**

Add to both environments: `AUTH_ISSUER` (the Supabase project issuer already published in `.env.example`), `AUTH_AUDIENCE = "authenticated"`, `RATE_LIMIT_PER_MINUTE = "60"`, `QUOTA_USAGE_PERCENT = "0"`. `AUTH_SECRET` is a secret: it is documented as `wrangler secret put`, never a file value.

Run: `npm run check:worker-vars -- --env production` and `--env development`
Expected: `result: ALLOWED`.

```bash
git add apps/api/wrangler.toml scripts .env.example
git commit -m "chore(api): declare auth and limit configuration, gate it before deploy"
```

---

### Task 7: Documentation and phase status

**Files:**
- Create: `docs/API.md`, `docs/AGENTS.md`
- Modify: `docs/SECURITY.md`, `docs/ENVIRONMENT.md`, `docs/DEVELOPMENT.md`, `docs/EXECUTION-PLAN.md`

- [ ] **Step 1: Write `docs/API.md`** — endpoints, auth header, scope matrix, error codes, rate-limit headers, retry semantics, readiness contract, and the explicit statement that the limiter is per-isolate until a global binding is approved.
- [ ] **Step 2: Write `docs/AGENTS.md`** — registry fields, routing precedence, why a paid agent is refused at routing time, the A2A envelope, MCP tool list with read/write, and what is *not* implemented (no execution, no polling).
- [ ] **Step 3: Update the phase status** in `docs/EXECUTION-PLAN.md` in the same voice as Phases 1–3, and record the owner-only activation steps.

- [ ] **Step 4: Run the full gate and commit**

Run: `npm run verify && node scripts/check-no-secrets.mjs`
Expected: all tests pass; secret scan exit 0.

```bash
git add docs
git commit -m "docs: API contract, agent routing, scope matrix and phase 4 status"
```

---

## Acceptance

- `npm run verify` green, including the existing 157 tests.
- `npm run check:worker-vars -- --env production` and `--env development` both `ALLOWED`.
- `node scripts/check-no-secrets.mjs` exit 0.
- Every endpoint either requires a valid token or is explicitly public (`/healthz`, `/readyz`, `/api/v1/policy/*`).
- No cloud resource, binding, secret, deploy, or DNS record touched; USD 0.

## Out of scope (stated, not implied)

- No Supabase connection: `ProjectStore` is an interface with an in-memory test implementation. Wiring the real adapter belongs to the owner activation in `docs/DATA-MODEL.md`.
- No global rate limiting: a Cloudflare Rate Limiting binding is a separate, reviewed change; the per-isolate limiter is documented as a partial control.
- No agent execution loop: A2A returns an acceptance decision; execution is Phase 5/6 work with a real provider.
