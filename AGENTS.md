# Codex Operating Instructions — Raidan Studio

## Required reading

Read README.md and these documents before planning or changing the platform:
- docs/ARCHITECTURE.md
- docs/RESOURCE-INVENTORY.md
- docs/SUBDOMAINS.md
- docs/DATA-PLATFORM.md
- docs/INTEGRATIONS.md
- docs/EXECUTION-PLAN.md
- docs/ENVIRONMENT.md
- docs/SECURITY.md

## Non-negotiable constraints

- Preserve all existing cloud resources and data. Never delete, replace, pause, migrate, or rename a resource without an impact report and explicit user approval.
- Do not create paid resources, upgrade plans, or enable billable add-ons without showing expected recurring and usage-based costs and obtaining approval.
- Do not run production renders, publish production deployments, or trigger creative-production batches automatically. Production is manual-trigger only.
- Do not allow Production until Writing and Visual Development have explicit approved states.
- Do not install or run local AI inference models. AI generation uses approved cloud providers. Local Windows DCC apps are for editing, compositing, animation assembly, and rendering where assigned.
- A connected ChatGPT plugin is not a runtime API credential. Backend services need their own OAuth/API credentials.
- Never log, print, commit, or paste secret values. Report variable names and presence/absence only.
- Do not put secrets in GitHub, Notion, Linear, prompts, logs, or screenshots.
- Do not point DNS at a service until its origin is deployed and health-checked.
- Do not create a second LLM gateway until LiteLLM vs OmniRoute has been benchmarked. One canonical gateway only.
- Keep Redis optional until a real runtime dependency is demonstrated.
- Do not add a database merely because a free plan exists; each database must own a distinct responsibility.

## Product context

- Workspace: Raidan Studio.
- Windows root: `D:\CreativeStudio`.
- UI language: Arabic operator labels and status; technical identifiers remain English.
- Pipeline: Writing → Visual Development → Production → Review → Final.
- User controls priorities and selects what runs next.
- Agent assignment is by task type and explicit provider capability.
- Local DCCs are accessed through supported MCP/bridge integrations; detect installed apps and versions before using them.
- Cloud services must be replaceable behind adapters and environment configuration.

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
- Keep real secrets in provider Secret Managers or ignored local .env files.
- Run scripts/validate-env.mjs with the appropriate profile.
- Never commit .env, credentials, certificates, private keys, database dumps, or media assets.
- A task is done only when acceptance criteria pass, the right owner approves it, documentation is updated, and production/data-preservation constraints remain intact.


## Codex task execution

- Start large tasks in Ask/Plan mode using CODEX_START.md and the staged prompts in prompts/.
- The first pass must be read-only discovery; do not implement until the user approves the phase plan.
- Never infer access to ChatGPT plugins from their presence in ChatGPT. Verify independent backend API/OAuth credentials.
- For every provider, document measurable value, capability, auth, limits, cost, data retention, failure mode, and adapter tests before enabling it.
