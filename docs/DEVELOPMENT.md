# Development workflow

Phase 1 is the engineering foundation: the repository builds, tests run, and the zero-cost
policy is executable code. Phase 2 adds the manual, gated deployment pipeline
(`docs/HOSTING.md`); deploying still requires the owner's credentials and an explicit approval,
and nothing is deployed by CI.

## Where to work

- Clone the repository anywhere outside `D:\CreativeStudio`. That path is the Windows
  material-exchange workspace and must not hold the application checkout (`docs/LOCAL-SYNC.md`).
- `D:\CreativeStudio` is never used as a repository path, build root, or runtime host.

## Toolchain

Node `^22.12.0 || ^24.0.0 || >=26.0.0` (the range `vitest` 5 and `vite` 8 support), pinned in
`.nvmrc` to `22` and declared in `package.json` under `engines`. TypeScript is strict and ESM.

## Commands

```bash
npm install            # install workspace dependencies
npm run verify         # typecheck + lint + tests — the single CI gate
npm run typecheck      # tsc --noEmit
npm run lint           # oxlint --deny-warnings apps packages scripts
npm test               # vitest run — unit suite, no runtime spawned
npm run test:e2e       # vitest with a real `wrangler dev` runtime (own config)
npm run check:secrets  # fail on credential-shaped content in tracked files
npm run check:worker   # start the Worker twice: free_only must serve, paid must 503
npm run check:worker-vars  # read apps/api/wrangler.toml: paid flags, policy, env identity
npm run preflight      # zero-cost pre-deploy report; exits 1 when blocked
npm run health         # strict health check against a live URL
npm run db:migrate     # apply db/migrations (needs DATABASE_URL; --dry-run lists first)
npm run db:audit       # post-apply audit: RLS, policies, append-only, drift, anon grants
npm run dev -w @raidan/api    # local worker via wrangler (wrangler.toml sets BILLING_POLICY)
npm run deploy:dry-run -w @raidan/api   # bundle the production environment, deploy nothing
```

`npm test` does not spawn a runtime: `scripts/test/worker-e2e.test.mjs` is excluded from the unit
config and runs only through `npm run test:e2e`, which CI runs as its own job. Keeping it out of
`verify` keeps the primary gate hermetic and fast; the real-runtime proof still gates every
branch.

`npm run check:env` runs `scripts/validate-env.mjs` against the process environment, so it needs
populated variables. To check the template itself, run:

```bash
node scripts/validate-env.mjs --profile local-sync --file .env.example
```

`npm run check:secrets -- --path <file>` scans one file instead of the tracked tree. The scanner
also has a self-test (`scripts/test/check-no-secrets.test.mjs`) that runs as part of `npm test`.

## CI

`.github/workflows/ci.yml` runs four jobs: `npm run verify`, the tracked-secret scan,
`check:worker-vars` for both environments plus `wrangler deploy --dry-run --env production`
(bundle only, never a deploy), and `npm run test:e2e` (a real Worker that must serve health when
free-only, refuse with 503 when paid, and reject a wrong expected environment).

`.github/workflows/deploy.yml` is the only workflow that deploys, and only by
`workflow_dispatch` from `main` behind a protected GitHub environment: preflight → worker artifact
gate → dry-run → `wrangler deploy` → live health check pinned to the dispatched environment.
`scripts/test/workflows.test.mjs` fails if any second trigger, a deploy job off `main`, a
job-level cloud token, or a `Deploy` step that is still a dry run is ever added to it. The runbook
is `docs/HOSTING.md`.

The repository uses the **SHA-256 object format**, so those jobs do not use `actions/checkout`:
it initialises a SHA-1 repository and fetches by raw commit SHA, which cannot address SHA-256
objects, and fails with `couldn't find remote ref <sha>`. Each job instead runs
`git init --object-format=sha256` and fetches `${GITHUB_REF}` by name. Keep that shape when
editing the workflow, and check out by ref name in any new job.

## Layout

```
apps/api/            Cloudflare Worker: policy gate, token auth, agents, MCP, A2A
packages/policy/     dependency-free decision engine (default-deny)
packages/domain/     shared pipeline stages, entity types, audit records (pure, no I/O)
packages/auth/       JWT verification, scope matching, replay guard
packages/agents/     agent registry, routing precedence, A2A envelope validation
packages/resilience/ bounded retry and fixed-window rate limiter
db/migrations/       ordered, checksummed PostgreSQL migrations
scripts/             environment validator, tracked-secret scanner, migration runner, local bootstrap
docs/                architecture, policy, plans
infra/cloudflare/    existing deployed Worker source (do not modify without approval)
```

## Runtime guard contract

`apps/api` refuses to serve (`503 BLOCKED_BY_ZERO_COST_POLICY`) unless the runtime environment is
configured for zero-cost operation:

- `BILLING_POLICY` must be **exactly** `free_only`. An absent or empty value is a missing
  declaration, not permission, and is rejected.
- `ALLOW_PAID_SERVICES`, `ALLOW_USAGE_OVERAGE`, `ALLOW_PAID_AI_APIS`, and `ALLOW_PLAN_UPGRADES`
  must all be false. Any truthy spelling (`true`, `1`, `yes`, `on`, case-insensitive) blocks
  traffic and is named in the 503 body.

The guard covers `/healthz` deliberately: a misconfigured deployment must fail its own health
check rather than report healthy while contradicting `docs/FREE-TIER-DEPLOYMENT.md`. The 503 body
includes the effective `billingPolicy` and the list of `violations` so the misconfiguration is
visible from the failing endpoint.

## API, auth and agents

`createApp(options)` composes the worker in one fixed order, and each step is testable in isolation:

1. zero-cost gate (skipped only for `/readyz`),
2. quota gate — `QUOTA_USAGE_PERCENT >= 85` refuses mutating protected requests with `QUOTA_STOP`,
3. token resolution — `@raidan/auth` verifies the JWT and claims a `jti` in the replay guard,
4. rate limit — per-isolate fixed window keyed by actor subject, else client IP,
5. audit — exactly one record per protected request, including denials,
6. scope guard, then the handler.

`packages/auth` verifies compact JWS with a fixed algorithm allowlist, exact issuer, audience
(normalising Supabase's space-delimited `scope`), mandatory `exp` with skew, and a replay guard.
`packages/agents` holds the registry contract and the routing precedence documented in
`docs/AGENTS.md`; a paid agent is refused at routing time rather than filtered out silently.
`packages/resilience` provides `retry()` (idempotent-only, transient-only, ceiling and budget) and
`FixedWindowLimiter` (bounded key store, honest `Retry-After`). The limiter is per isolate: a global
limit needs a reviewed Cloudflare binding and is explicitly out of scope.

The endpoint and error-code contract is `docs/API.md`. Tests mint short-lived HS256 fixtures at run
time (`apps/api/test/token.ts`); no token is ever committed.

## Readiness

`GET /readyz` reports `policy`, `auth`, `registry`, and `store`. It answers even when the zero-cost
gate would block every other route, because a probe that cannot explain a misconfiguration is
useless. Policy, auth, or registry failing makes it `503 not_ready`; `store: not_configured` does
not, because read tools work and write tools say so.

## Decision engine

`@raidan/policy` implements the mandatory pre-deploy gate as code:

- `evaluatePlan(descriptor)` returns `ALLOWED` or `BLOCKED_BY_ZERO_COST_POLICY` and reports every
  violated rule. It denies by default: a field that is absent or not a boolean is treated as
  unsafe (`recurringFree` must be exactly `true`; `trialCreditDependent`, `overageBillable`, and
  `meteredBilling` must be exactly `false`). An empty descriptor returns a blocked decision rather
  than throwing.
- `METERED_BILLING` covers per-request, per-token, and per-compute pricing, which can cost money
  with no monthly fee and no "overage" in the plan sense (for example paid AI APIs).
- `assertZeroCost(descriptor)` throws `ZeroCostPolicyError` for any blocked offer.
- `checkQuota(percent)` returns `ok` / `warn` (>= 70) / `stop` (>= 85), matching the thresholds in
  `docs/ARCHITECTURE.md`. A missing or non-finite measurement is read as zero usage, never as
  `stop`, so it cannot silence a provider.

The HTTP boundary additionally rejects unknown fields (so `usage_percent` cannot be silently
ignored), non-JSON content types (`415`), oversized declared bodies (`413`), and a known path with
the wrong method (`405`).

## Database

`db/migrations/*.sql` is the only description of the schema, and it is executed rather than
reviewed: `scripts/test/db-schema.test.mjs` applies the real files to PGlite (PostgreSQL compiled to
WASM) and then tries to break each guarantee. No server and no credentials are needed for
`npm test`; PGlite is a dev dependency and nothing ships from it.

`scripts/lib/migrate.mjs` is shared by the CLI and the tests. It orders files by version, hashes
each file after normalizing line endings (a CRLF checkout must not look like drift), applies each
migration in its own transaction, and records version + checksum in `schema_migrations`. On a later
run a changed checksum, or a file that disappeared, raises `MigrationDriftError` and the CLI exits
`3`: history is fixed by adding a migration, never by editing an applied one.

`npm run db:audit` answers what the migration log cannot: RLS is on for every table, every tenant
table has a policy, history tables have BEFORE UPDATE/DELETE triggers, no `bytea` column exists,
`anon` holds no grant, the helper functions are still `SECURITY DEFINER`, and no file is pending or
drifted. Run it after `db:migrate` and before any service points at the database.

The invariants that matter live in SQL, not only in TypeScript: the production gate is a CHECK
constraint, asset versions and audit events are append-only by trigger, `shots.estimated_cost_usd`
is constrained to `0`, and child tables reference `(tenant_id, parent_id)` so one tenant cannot
attach a row to another. `packages/domain` mirrors the stage machine for callers, but the database
is the last word.

Applying the migrations to Supabase is an owner action with a connection string; the procedure,
bootstrap snippet, and rollback story are in `docs/DATA-MODEL.md`.

## Secret scan

`scripts/check-no-secrets.mjs` scans every tracked file, including `docs/` and `prompts/`, and
fails on: private-key blocks, GitHub/OpenAI/Supabase token shapes, JWTs, connection strings
carrying `user:password@`, and populated assignments to `*_SECRET`, `*_TOKEN`, `*_PASSWORD`,
`*_API_KEY`, `*_ACCESS_KEY`, `*_CREDENTIALS`, `*_DSN`, `DATABASE_URL`, or `*_KEY` values of
credential length. Placeholder conventions (`__SET_ME__`, `<...>`, `${...}`, empty) are accepted;
files larger than 2 MB are reported as skipped rather than ignored silently. Only `path:line` and
the rule name are printed — never the value.

## Not in this phase

Wiring the API to the database, the Arabic control-center UI, and the local sync bridge. The MCP and
A2A surfaces exist and are scoped, but they accept work rather than execute it: no agent runtime, no
queue, no polling. Each remaining piece waits for its own approved phase in
`docs/EXECUTION-PLAN.md`. Worker deployment is implemented as a pipeline but has not been executed:
it waits for owner credentials and an approved dispatch (`docs/HOSTING.md`). The migrations are
written and tested but have not been applied to Supabase (`docs/DATA-MODEL.md`).

## Cost

Dependencies are open source. CI runs on GitHub's included allowance. No deployment, no paid API,
no trial credit.
