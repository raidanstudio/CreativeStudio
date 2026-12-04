# Free hosting runbook — Cloudflare Workers Free / API edge

Phase 2 makes the Phase 1 Worker deployable through a manual, gated pipeline. It does not
deploy anything by itself: the pipeline is built and proven locally, and the live steps below
wait for the owner's credentials and an explicit approval.

Nothing in this document costs money. If a step cannot stay at USD 0, stop and report it
instead of proceeding (`docs/FREE-TIER-DEPLOYMENT.md`).

## 1. Pre-deploy gate (the mandatory report)

`docs/FREE-TIER-DEPLOYMENT.md` requires seven fields before any deployment. This is the filled
version for the only provider Phase 2 activates, and `scripts/preflight-deploy.mjs` prints and
enforces it on every deploy run.

| Field | Value |
|---|---|
| Provider and exact plan | Cloudflare Workers **Free** (`raidanstudio-api`, environment `production`) |
| Proof the plan is recurring $0 | Workers Free is a permanent plan tier, not a trial: 100,000 requests/day, 10 ms CPU per invocation, 128 MB memory. No trial credit is involved. |
| Payment method required | No. The Free plan deploys without a card. The pipeline refuses to run if any `ALLOW_*` paid flag is truthy, and no paid plan may be activated. |
| Hard quota and behaviour at the limit | 100,000 requests/day. With no paid plan attached the allowance is a hard stop: requests beyond it are rejected until the daily reset, not billed. |
| Automatic overage billing | Not possible while no paid plan is attached — this is the assumption the gate treats as the $0 proof, and it refuses the deploy if a flag contradicts it. |
| Estimated usage for this workload | One endpoint (`/healthz`) plus a policy API used by agents and the control center. Phase 2 projects well under 1% of the daily allowance; declare the number you expect when dispatching. |
| Stop mechanism before 70–85% | `scripts/preflight-deploy.mjs` warns at 70% (`QUOTA_WARNING`) and exits non-zero at 85% (`QUOTA_STOP`), which fails the deploy job. Live usage is read from the Cloudflare dashboard (section 5). |

Cloudflare Access (Zero Trust) is used to keep the origin private. Access has a free tier; this
runbook creates at most one application and two policies, which stays inside it. If the
dashboard ever asks for a payment method for Access, stop and report it.

## 2. Ordered runbook

Each step states its exact command or dashboard action and what proves it worked.

**Step 1 — Create a least-privilege API token (owner, Cloudflare dashboard).**
My Profile → API Tokens → Create Token → Custom token:
Workers Scripts: **Edit**; Zone → Workers Routes: **Edit** (only needed when attaching the
custom hostname); everything else: none. Scope it to the one account and zone.
Store it — never in a file, never in `D:\CreativeStudio`.

**Step 2 — Store the credentials and the per-environment values (owner).**
Repository → Settings → Environments → create `development` and `production`.
On `production`, add required reviewers (this is the approval gate the workflow waits on).
Add environment secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to **both**
environments.

Each environment also needs two variables, because the health step proves *which* deployment
answered and the preflight only permits a host on a declared list:

| Environment | Variable | Value |
|---|---|---|
| `development` | `PUBLIC_API_URL` | `https://raidanstudio-api-development.<account-subdomain>.workers.dev` |
| `development` | `ALLOWED_API_HOSTS` | `raidanstudio-api-development.<account-subdomain>.workers.dev` |
| `production` | `PUBLIC_API_URL` | first run: `https://raidanstudio-api.<account-subdomain>.workers.dev`; after step 7: `https://api.raidanstudio.com` |
| `production` | `ALLOWED_API_HOSTS` | first run: `raidanstudio-api.<account-subdomain>.workers.dev`; after step 7: `raidanstudio-api.<account-subdomain>.workers.dev,api.raidanstudio.com` |

The `/healthz` payload carries `environment` (`development` or `production`) from the
`DEPLOYMENT_ENV` variable in `apps/api/wrangler.toml`, and the deploy's health step passes
`--expect-environment <dispatched environment>`. A `production` dispatch pointed at the
development Worker therefore fails its own deploy instead of reporting green.

**Step 3 — Dispatch the deploy (owner).**
Actions → `deploy` → Run workflow → `environment: development`, `projected_usage_percent: 0`.
Expected: every step green; the last one prints
`healthy: HTTP 200 with service=raidanstudio-api, billingPolicy=free_only, environment=development (N attempt(s))`.
A failure here is the pipeline working: read the blocking step, fix the cause, dispatch again.

**Step 4 — Verify the origin by hand.**
```bash
curl -s https://raidanstudio-api-development.<account-subdomain>.workers.dev/healthz
# expected: {"status":"ok","service":"raidanstudio-api","billingPolicy":"free_only","environment":"development"}
```
Also confirm the guard is live, not just the route: a deployment whose `BILLING_POLICY` is not
exactly `free_only` answers `503 BLOCKED_BY_ZERO_COST_POLICY`. `scripts/verify-worker-e2e.mjs`
proves both halves — plus the wrong-environment rejection — locally on every CI run.

**Step 5 — Production origin, temporary public window (owner).**
Point the `production` environment's `PUBLIC_API_URL` and `ALLOWED_API_HOSTS` at
`raidanstudio-api.<account-subdomain>.workers.dev` (step 2 table). Then, in
`apps/api/wrangler.toml`, set `workers_dev = true` under `[env.production]`, commit, push, and
dispatch `deploy` with `environment: production`. The `production` environment approval is the
gate. Expected: green run and a healthy `workers.dev` origin, with `environment=production`.

**Step 6 — Attach the hostname (owner).**
Uncomment the `[[env.production.routes]]` block in `apps/api/wrangler.toml`
(`pattern = "api.raidanstudio.com"`, `custom_domain = true`), commit, push, dispatch again.
Wrangler creates the DNS record as part of the deploy. `docs/SUBDOMAINS.md` allows this only
because the origin is already deployed and health-checked (steps 4–5).

**Before dispatching, check the existing DNS records for `api.raidanstudio.com`.** A Railway
verification `TXT` record is already present at that name from an earlier setup. A `TXT` record
does not conflict with the `CNAME`/`AAAA` a Workers custom domain needs, so it can stay. If
Cloudflare instead reports a real conflict, **stop and report it** — never delete an existing
record to make the deploy pass.

**Step 7 — Make it private with Access, then close the window (owner).**
Zero Trust → Access → Applications → Add a self-hosted application for
`api.raidanstudio.com` with two policies: allow the owner's email, and allow a service token.
Create that service token and store it as secrets `CF_ACCESS_CLIENT_ID` and
`CF_ACCESS_CLIENT_SECRET` in the `production` environment (the health step sends them).
Then set `workers_dev = false` under `[env.production]`, set `PUBLIC_API_URL` to
`https://api.raidanstudio.com`, add `api.raidanstudio.com` to `ALLOWED_API_HOSTS`, commit, push,
and dispatch once more.

**Step 8 — Prove privacy and health together.**
```bash
curl -s -o /dev/null -w "%{http_code}\n" https://api.raidanstudio.com/healthz   # expect 302 or 403
npm run health -- --url https://api.raidanstudio.com/healthz --attempts 5 \
  --expect-environment production
```
An unauthenticated browser must see the Access login, and the authenticated check must return
the zero-cost payload. If `npm run health` passes without Access credentials, the application or
its policy is not covering `/healthz` — fix that before calling Phase 2 done.

## 3. The temporary public window

Steps 5–7 leave the `workers.dev` origin reachable without Access for the length of one deploy
cycle. Why: `docs/SUBDOMAINS.md` forbids pointing DNS at an origin that has not been deployed and
health-checked, and a Worker with `workers_dev = false` and no route is unreachable — there would
be nothing to check. The window therefore precedes DNS.

It serves the policy gate and `/healthz` only: no database binding, no R2 binding, no data. It is
closed in the same run (step 7), and the committed `wrangler.toml` keeps
`workers_dev = false` so a later deploy cannot reopen it by accident. A deploy whose committed
configuration leaves `workers_dev` open prints `WORKERS_DEV_ENABLED` as a warning — from
`scripts/check-worker-vars.mjs`, which reads `apps/api/wrangler.toml` itself rather than the
runner's environment.

## 4. Cold start and availability

- Workers Free runs on V8 isolates: no container boot, so a cold start is milliseconds at most.
  There is no sleeping tier and no cold-start penalty to document.
- The plan allows no SLA. A platform incident on Workers Free is an outage of this endpoint;
  the accepted handling is to retry from the caller, not to buy a paid plan.
- Access adds one redirect for unauthenticated browsers and no measurable latency for a service
  token.
- **Railway Free is deliberately not activated in Phase 2.** No Phase 2 workload needs a
  request-driven service that can sleep, and creating one to "have it ready" adds an idle origin,
  a second credential set, and a quota to monitor. Phase 4 revisits this when an agent/API
  workload exists (`docs/FREE-TIER-DEPLOYMENT.md` line 13).

## 5. Quota monitoring

- Where the numbers come from: Cloudflare dashboard → Workers & Pages → the Worker → Metrics
  (requests per day, CPU time per request, errors).
- Check it after every deploy and weekly while the endpoint is live.
- Thresholds from `docs/ARCHITECTURE.md`: warn at **70%** (70,000 requests/day), hard stop at
  **85%** (85,000). At a stop, disable the calling feature — do not upgrade.
- `--projected-usage` is the number you declare at dispatch, not a live measurement. It prevents
  a deploy that is already known to be too close to the limit; it does not observe traffic.

## 6. What is and is not verified

Verified in the repository, on this machine and in CI, with no credentials:

| Claim | Evidence |
|---|---|
| The gate blocks paid flags (any case), missing credentials, off-list hosts, and >= 85% usage | `scripts/test/preflight-deploy.test.mjs` (18 tests) |
| The gate reads the configuration that will actually ship, not the runner's environment | `scripts/test/check-worker-vars.test.mjs` (12 tests on a TOML parser + the real `wrangler.toml`) |
| The health check rejects HTML login pages, paid payloads, a foreign service, the wrong environment, 503s, and hangs, and refuses to send Access credentials over plaintext http | `scripts/test/health-check.test.mjs` (11 tests, real HTTP servers) |
| A real Worker serves health when `free_only`, refuses with 503 when paid, and rejects a wrong expected environment | `scripts/test/worker-e2e.test.mjs` via real `wrangler dev` |
| Production and development environments bundle without an account | `wrangler deploy --dry-run` for both, plus `check:worker-vars` for both |
| The deploy pipeline has exactly one trigger, cannot run off `main`, keeps its token out of job-level env, runs preflight → artifact gate → deploy → health in order, and cannot pass while `Deploy` is a dry run | `scripts/test/workflows.test.mjs` (9 tests reading the workflow files) |
| Nothing is deployed and nothing is spent | No credentials in the environment; no cloud call is made by any of the above |

Not verified, because it needs the owner and a live account:

| Item | Blocked on |
|---|---|
| A successful live deploy and health check | Steps 1–3 (token, environment secrets, approval) |
| Access private and the public window closed | Steps 5–8 |
| Real usage below 70% | Traffic after the endpoint exists |
| `api.raidanstudio.com` DNS/TLS | Step 6 |

Until those pass, the honest status of Phase 2 acceptance is **pipeline complete, deployment
pending owner credentials**.
