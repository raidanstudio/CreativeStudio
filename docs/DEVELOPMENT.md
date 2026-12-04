# Development workflow — Phase 1

Phase 1 is the engineering foundation: the repository builds, tests run, and the zero-cost
policy is executable code. No cloud resource is created and nothing is deployed in this phase.

## Where to work

- Clone the repository anywhere outside `D:\CreativeStudio`. That path is the Windows
  material-exchange workspace and must not hold the application checkout (`docs/LOCAL-SYNC.md`).
- `D:\CreativeStudio` is never used as a repository path, build root, or runtime host.

## Commands

```bash
npm install          # install workspace dependencies
npm run verify       # typecheck + lint + tests (the CI gate)
npm run typecheck    # tsc --noEmit
npm run lint         # oxlint --deny-warnings apps packages scripts
npm test             # vitest run
npm run check:env    # scripts/validate-env.mjs, free-policy profile
npm run check:secrets # fail on credential-shaped content in tracked files
```

`npm run check:secrets -- --path <file>` scans one file instead of the tracked tree; it is how
the scanner itself is exercised.

## Layout

```
apps/api/            Cloudflare Worker that exposes the policy gate
packages/policy/     dependency-free decision engine (default-deny)
scripts/             environment validator, tracked-secret scanner, local bootstrap
docs/                architecture, policy, plans
infra/cloudflare/    existing deployed Worker source (do not modify without approval)
```

## Runtime guard contract

`apps/api` refuses to serve (`503 BLOCKED_BY_ZERO_COST_POLICY`) unless the runtime environment is
configured for zero-cost operation:

- `BILLING_POLICY` must be absent or exactly `free_only`.
- `ALLOW_PAID_SERVICES` must not be `true`.

The guard covers `/healthz` deliberately: a misconfigured deployment must fail its own health
check rather than report healthy while contradicting `docs/FREE-TIER-DEPLOYMENT.md`.

## Decision engine

`@raidan/policy` implements the mandatory pre-deploy gate as code:

- `evaluatePlan(descriptor)` returns `ALLOWED` or `BLOCKED_BY_ZERO_COST_POLICY` and reports every
  violated rule. A vague descriptor is blocked (`MISSING_OFFER_IDENTITY`), never allowed by omission.
- `assertZeroCost(descriptor)` throws `ZeroCostPolicyError` for any blocked offer.
- `checkQuota(percent)` returns `ok` / `warn` (>= 70) / `stop` (>= 85), matching the thresholds in
  `docs/ARCHITECTURE.md`.

## Not in this phase

Supabase schema and migrations, Worker deployment, the Arabic control-center UI, MCP/A2A
gateways, and the local sync bridge. Each waits for its own approved phase in
`docs/EXECUTION-PLAN.md`.

## Cost

Dependencies are open source. CI runs on GitHub's included allowance. No deployment, no paid API,
no trial credit.
