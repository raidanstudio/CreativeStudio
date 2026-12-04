# Codex Operating Instructions — Raidan Studio

## Required reading

Read README.md and these documents before planning or changing the platform:
- docs/ARCHITECTURE.md
- docs/FREE-TIER-DEPLOYMENT.md
- docs/LOCAL-SYNC.md
- docs/RESOURCE-INVENTORY.md
- docs/SUBDOMAINS.md
- docs/DATA-PLATFORM.md
- docs/INTEGRATIONS.md
- docs/EXECUTION-PLAN.md
- docs/ENVIRONMENT.md
- docs/SECURITY.md

## Non-negotiable constraints

- Preserve all existing cloud resources and data. Never delete, replace, pause, migrate, or rename a resource without an impact report and explicit user approval.
- STRICT FREE-ONLY POLICY (current phase): do not create, activate, upgrade, subscribe to, or use any paid plan, paid add-on, paid API, usage-based service outside its verified free allowance, trial credit, or paid overage. The allowed incremental spend is exactly USD 0. If a task cannot stay at $0, stop and propose a free alternative; do not ask Codex to proceed with billing.
- Do not run production renders, publish production deployments, or trigger creative-production batches automatically. Production is manual-trigger only.
- Do not allow Production until Writing and Visual Development have explicit approved states.
- Do not install or run local AI inference models. Cloud AI providers may be called only when an ongoing $0 free allowance is verified and paid overage is technically prevented; otherwise keep the adapter disabled. Local Windows DCC apps are for editing, compositing, animation assembly, and rendering where assigned.
- A connected ChatGPT plugin is not a runtime API credential. Backend services need their own OAuth/API credentials.
- Never log, print, commit, or paste secret values. Report variable names and presence/absence only.
- Do not put secrets in GitHub, Notion, Linear, prompts, logs, or screenshots.
- Do not point DNS at a service until its origin is deployed and health-checked.
- Do not create a second LLM gateway until LiteLLM vs OmniRoute has been benchmarked. One canonical gateway only.
- Keep Redis optional until a real runtime dependency is demonstrated.
- Do not add a database merely because a free plan exists; each database must own a distinct responsibility.

## Product context

- Workspace: Raidan Studio.
- `D:\CreativeStudio` is ONLY the Windows material-exchange and synchronization workspace for local DCC applications and local agents. It is NOT the application repository, cloud build root, backend host, database host, or primary runtime.
- UI language: Arabic operator labels and status; technical identifiers remain English.
- Pipeline: Writing → Visual Development → Production → Review → Final.
- User controls priorities and selects what runs next.
- Agent assignment is by task type and explicit provider capability.
- Local DCCs are accessed through supported MCP/bridge integrations; detect installed apps and versions before using them.
- Cloud services must be replaceable behind adapters and environment configuration.
- Build and test the application in Codex Cloud against the GitHub repository. Do not instruct the user to clone the project to `D:\CreativeStudio` as a prerequisite.
- Codex Cloud is the engineering/build environment, not the permanent production host. GitHub is the source of truth; deploy runtime components only to approved free-tier hosting.
- Hosting is split by capability: Cloudflare Free for edge, Access, static UI and small Workers; Railway Free only for small request-driven services that fit its monthly free credits and sleep behavior; Supabase Free for relational data; existing R2 free allowance for objects; Zilliz Free and Neo4j AuraDB Free only if the account's free resources are available and within quotas.
- Vercel Hobby is not approved for Raidan Studio's commercial workloads; do not deploy business production workloads or upload proprietary project assets there. Its current Hobby terms restrict use to personal/non-commercial purposes and include content-training terms. Reconsider only if a compliant $0 plan becomes available (paid plans remain disallowed).
- Do not activate Vercel Blob/Drives, Cloudflare paid Workers, Stream/Images, Railway Hobby/Pro, paid Redis, or any other paid add-on.

## Engineering workflow

For every task:
1. Inspect repository and current resource state.
2. State intended change, affected services, dependencies, cost, and rollback.
3. Break work into small commits and Linear issues.
4. Implement only the current phase.
5. Add tests and observable health checks.
6. Update architecture, environment, resource inventory, and runbooks.
7. Report exact files/resources changed, tests run, and remaining blockers.

Never claim a deployment, domain, database, or integration is ready without a live health check.

## Data ownership

- Supabase: operational records, users, permissions, workflow state, asset metadata, audit events.
- Zilliz: embeddings and vector retrieval; source content remains in its authoritative store.
- Neo4j: graph relationships, provenance, chronology, causal and continuity links.
- R2: binary media, references, generated assets, backups.
- Linear: engineering delivery tracking, not runtime state.
- Notion: SOPs, human-readable knowledge, agent guidance; not source code or secrets.
- GitHub: source code, infrastructure-as-code, docs, tests, release history.

## Provider policy

Use a provider only when it matches the task and measurably improves quality, consistency, reliability, turnaround, cost, or auditability. Every adapter must define capabilities, input/output schema, auth, cost, limits, retries, data retention, quality checks, and failure behavior.

Mixos is an interactive 3D authoring/previsualization tool when a session is connected; it is not an orchestration backend or always-on service.

## Environment and definition of done

- Use .env.example as the canonical variable inventory.
- Keep real cloud secrets only in Codex Cloud environment secrets or the relevant provider Secret Manager. Do not create or store cloud .env files on the Windows sync workspace.
- Run scripts/validate-env.mjs with the appropriate profile.
- Never commit .env, credentials, certificates, private keys, database dumps, or media assets.
- A task is done only when acceptance criteria pass, the right owner approves it, documentation is updated, and production/data-preservation constraints remain intact.


## Codex task execution

- Start large tasks in Ask/Plan mode using CODEX_START.md and the staged prompts in prompts/.
- The first pass must be read-only discovery; do not implement until the user approves the phase plan.
- Never infer access to ChatGPT plugins from their presence in ChatGPT. Verify independent backend API/OAuth credentials.
- For every provider, document measurable value, capability, auth, limits, cost, data retention, failure mode, and adapter tests before enabling it.


## Cloud-first build and local sync boundary

- The cloud application repository is raidanstudio/CreativeStudio on GitHub and is edited/tested in Codex Cloud. The user's Windows D:\CreativeStudio folder is a sync workspace only.
- Cloud asset metadata and workflow state are authoritative in the cloud database; binary media lives in the existing private/public R2 buckets according to access policy. Local folders hold versioned working copies and transfers.
- Local bridge/agents initiate outbound HTTPS sync to the cloud. Do not expose a local inbound server or require a tunnel by default. Use device-scoped authorization, short-lived signed URLs, checksums, resumable transfers, and explicit device approval.
- Never propagate local deletes to cloud. Never overwrite a newer asset version silently. Conflicts create separate copies and a manifest entry. Final publishing remains human-approved.
- Never place cloud service-role keys, R2 secret keys, provider API keys, or .env files in the sync workspace. Store device credentials in Windows Credential Manager or an approved OS secret store.
- Use scripts/bootstrap-windows.ps1 only to create the local sync folder structure. It must not clone/build the cloud application, create .env, install dependencies, or configure hosting.

## Zero-cost hosting guardrails

- Before every deploy or resource creation, verify the provider's current free-plan eligibility, quota, commercial-use terms, payment-method requirement, and overage behavior from official documentation.
- Do not rely on one-time trial credits as a free recurring plan.
- Set platform-level usage limits/alerts where available, but do not treat alerts as a hard billing cap. Keep workload below 70% of published free quotas and stop before any overage.
- If a provider requires a payment method or has unavoidable usage-based billing without a hard stop, do not activate it unless an existing account configuration guarantees $0 and the user has approved that exact configuration.
- If a free service sleeps, pauses, or has no SLA, document the cold-start/availability tradeoff instead of upgrading.
- AI generation, image/video/audio APIs and automation browsers stay disabled unless a recurring $0 allowance is verified; subscription UI access does not imply free backend API usage.
