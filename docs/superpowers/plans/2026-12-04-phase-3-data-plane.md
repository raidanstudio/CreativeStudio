# Phase 3 — Data plane (as code, applied only by the owner)

Branch: `phase-3-data-plane` (base `de2f1cc`, `main`)
Scope rule: **no cloud call, no DDL against Supabase, no credential leaves this machine.** Everything
here is authored, executed against a local PostgreSQL (PGlite, WASM) in tests, and applied to the
real project only by an explicit owner action.

## Why PGlite

Phase 3's acceptance is "versioned migrations, RLS, tests". A migration that has never executed is
not evidence, and running it against Supabase now would be DDL without approval. PGlite is real
PostgreSQL compiled to WASM: it runs the actual files, including `security definer` functions,
`set role`, and row-level security. It is a dev dependency; nothing ships from it.

Divergence to keep in mind: PGlite reports PostgreSQL 19, Supabase runs 17.12. The SQL below stays
inside the intersection (no 18/19-only syntax).

## Data ownership (from docs/DATA-PLATFORM.md)

| Store | Owns | Never holds |
|---|---|---|
| Supabase Postgres | tenancy, projects, workflow state, asset metadata, approvals, audit | binary media, embeddings |
| R2 | the bytes an `asset_versions.r2_key` points at | queryable state |
| Zilliz / Neo4j | derived vectors / derived graph | source of truth |

The schema therefore has **no `bytea` column** and no binary content: an asset row is metadata plus
an R2 key, and a test asserts the absence of binary columns.

## Model

```
tenants 1─* members (user_id, role)
tenants 1─* projects (stage, writing_approved_at, visuals_approved_at, revision)
projects 1─* assets 1─* asset_versions
projects 1─* shots
projects 1─* approvals (writing | visuals | asset | shot | final)
tenants 1─* audit_events (append-only)
schema_migrations (runner bookkeeping)
```

Rules encoded in the database, not only in the application:

- **No Production before both approvals.** A `CHECK` rejects `stage in (production, review, final)`
  while either approval timestamp is null; inserting a `writing`/`visuals` approval sets it via
  trigger. The application cannot bypass it, and neither can a script.
- **Zero-cost in the data.** `shots.estimated_cost_usd` is `numeric` with `CHECK (= 0)`. Recording a
  paid shot requires a deliberate policy migration, which is exactly the review point we want.
- **Versions are immutable.** `asset_versions` rejects `UPDATE` and `DELETE` by trigger; uniqueness
  on `(asset_id, version)` and on `r2_key` makes an overwrite impossible rather than unlikely.
- **Audit is append-only.** Same trigger family on `audit_events`.
- **Tenant isolation is composite.** Child tables carry `tenant_id` and reference
  `(tenant_id, project_id)`, so a row cannot point at another tenant's project even when RLS is
  bypassed by a service role.
- **RLS on every tenant table**, keyed on `public.current_user_id()` (Supabase JWT claims GUC) and a
  `security definer` `public.is_tenant_member(uuid)` that avoids recursive policy evaluation.

## Tasks

1. `packages/domain` — shared stage machine and entity types: `canTransition` refuses skips and
   refuses Production without both approvals; `review → production` is the only rework edge.
   Pure functions, no I/O; the API and the UI will share them.
2. `db/migrations/0001_identity.sql` — roles/extension-free identity: `tenants`, `members`,
   `current_user_id()`, `is_tenant_member()`, and the `authenticated` role if absent.
3. `db/migrations/0002_projects_assets.sql` — enums, `projects`, `assets`, `asset_versions`,
   composite FKs, `updated_at`/`revision` trigger, immutability triggers.
4. `db/migrations/0003_workflow_audit.sql` — `shots`, `approvals`, approval→timestamp trigger,
   `audit_events` + append-only trigger.
5. `db/migrations/0004_rls.sql` — grants and one policy set per table; `anon` gets nothing.
6. `scripts/lib/migrate.mjs` — ordered loader with SHA-256 checksums, drift detection, transactional
   apply, `schema_migrations` bookkeeping. Shared by the CLI and the tests.
7. `scripts/db-migrate.mjs` — CLI (`--url`/`DATABASE_URL`, `--dry-run`, `--json`); never prints the
   connection string.
8. `scripts/db-audit.mjs` — post-apply audit: RLS enabled on every table, a policy per table, no
   binary columns, append-only triggers present, no migration drift.
9. Tests: migration apply/idempotency/drift, RLS isolation across two tenants, the production gate,
   approval trigger, immutability, composite FK, checksum/mime validation, audit script.
10. Docs: `docs/DATA-MODEL.md` (model, RLS, apply/rollback procedure, free-tier limits),
    `docs/DEVELOPMENT.md` commands, `docs/EXECUTION-PLAN.md` Phase 3 status.

## Acceptance

- `npm run verify` green with the new domain and database tests.
- `npm run db:audit` passes against the migrated local database in tests.
- Migrations are ordered, checksummed, idempotent, and drift-refusing.
- No cloud resource created or modified; nothing deployed; USD 0.

## Owner activation (not done here)

1. Put the Supabase connection string in the environment as `DATABASE_URL` (never in a file in
   `D:\CreativeStudio`).
2. `npm run db:migrate -- --dry-run` → review the list.
3. `npm run db:migrate` → applies inside transactions, records checksums.
4. `npm run db:audit` → must pass before any API points at the database.
5. Bootstrap the first tenant + owner member with the service role (a SQL snippet in
   `docs/DATA-MODEL.md`), because `authenticated` deliberately cannot create its own membership.

## Rollback

Every migration is additive and transactional. The rollback for this phase is `drop schema public
cascade` **only on the empty project**; once rows exist, rollback is a forward migration. The runner
refuses to re-apply a changed file, so a bad migration is corrected by adding a new one, never by
editing history.
