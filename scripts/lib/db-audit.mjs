/**
 * Post-apply audit: a readable, machine-checkable statement about whether the database is still in
 * the shape the migrations describe. It is run by tests against a real PostgreSQL (PGlite) and by
 * the owner against Supabase before any API points at it.
 *
 * It answers questions a migration log cannot: is RLS actually on, does every tenant table have a
 * policy, is history genuinely append-only, and does `anon` reach anything.
 */

import { detectDrift, loadMigrations, readApplied } from "./migrate.mjs";

export const EXPECTED_TABLES = [
  "tenants",
  "members",
  "projects",
  "assets",
  "asset_versions",
  "shots",
  "approvals",
  "audit_events",
  "schema_migrations"
];

/** Tables that must refuse UPDATE and DELETE. */
export const APPEND_ONLY_TABLES = ["asset_versions", "approvals", "audit_events"];

/** Functions whose elevated rights are a deliberate security decision, not an accident. */
export const SECURITY_DEFINER_FUNCTIONS = [
  "is_tenant_member",
  "is_tenant_owner",
  "can_write_tenant",
  "apply_approval",
  "bump_asset_version"
];

const quoted = (names) => names.map((name) => `'${name.replaceAll("'", "''")}'`).join(", ");

/**
 * @param {{exec: Function, query: Function}} db
 * @returns {Promise<Array<any>>}
 */
async function rows(db, sql) {
  const result = await db.query(sql);
  return result.rows;
}

/**
 * @param {{
 *   db: {query: Function},
 *   dir: string
 * }} options
 */
export async function runAudit({ db, dir }) {
  /** @type {Array<{id: string, status: "pass"|"fail", detail: string}>} */
  const checks = [];
  const check = (id, ok, detail) => {
    checks.push({ id, status: ok ? "pass" : "fail", detail });
  };

  // 1. Migration history matches the files on disk, and nothing is waiting to be applied.
  let migrations = { applied: 0, total: 0, pending: [], drift: [] };
  try {
    const files = await loadMigrations(dir);
    const applied = await readApplied(db);
    const comparison = detectDrift(files, applied);
    migrations = {
      total: files.length,
      applied: applied.size,
      pending: comparison.pending.map((migration) => migration.filename),
      drift: comparison.drift
    };
    check(
      "migrations:drift",
      comparison.drift.length === 0,
      comparison.drift.length === 0
        ? `${applied.size} applied file(s) match their recorded checksums`
        : comparison.drift.map((entry) => `${entry.version}: ${entry.reason}`).join("; ")
    );
    check(
      "migrations:pending",
      comparison.pending.length === 0,
      comparison.pending.length === 0
        ? "no file is waiting to be applied"
        : `not applied: ${comparison.pending.map((migration) => migration.filename).join(", ")}`
    );
  } catch (error) {
    check("migrations:drift", false, error instanceof Error ? error.message : String(error));
    check("migrations:pending", false, "migration files could not be read");
  }

  // 2. Every expected table exists, has RLS on, and has at least one policy (history excepted).
  const tableRows = await rows(
    db,
    `select c.relname as name,
            c.relrowsecurity as rls,
            (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'`
  );
  const byName = new Map(tableRows.map((row) => [row.name, row]));
  const missing = EXPECTED_TABLES.filter((name) => !byName.has(name));
  check(
    "tables:present",
    missing.length === 0,
    missing.length === 0 ? `${EXPECTED_TABLES.length} expected table(s) exist` : `missing: ${missing.join(", ")}`
  );

  for (const name of EXPECTED_TABLES) {
    const row = byName.get(name);
    if (row === undefined) continue;
    check(`rls:${name}`, row.rls === true, row.rls === true ? "enabled" : "row level security is OFF");
    if (name !== "schema_migrations") {
      check(
        `policy:${name}`,
        row.policies > 0,
        row.policies > 0 ? `${row.policies} policy(ies)` : "no policy: the table is closed to every request role"
      );
    }
  }

  // 3. No binary column: bytes belong in R2, not in the relational store.
  const binaryColumns = await rows(
    db,
    `select table_name, column_name
       from information_schema.columns
      where table_schema = 'public' and data_type = 'bytea'`
  );
  check(
    "columns:no-binary",
    binaryColumns.length === 0,
    binaryColumns.length === 0
      ? "no bytea column in public"
      : binaryColumns.map((row) => `${row.table_name}.${row.column_name}`).join(", ")
  );

  // 4. Append-only tables really have a BEFORE UPDATE and DELETE trigger.
  const triggerRows = await rows(
    db,
    `select c.relname as table_name,
            bool_or((t.tgtype & 2) <> 0 and (t.tgtype & 16) <> 0) as blocks_update,
            bool_or((t.tgtype & 2) <> 0 and (t.tgtype & 8) <> 0) as blocks_delete
       from pg_trigger t
       join pg_class c on c.oid = t.tgrelid
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and not t.tgisinternal
      group by c.relname`
  );
  const triggers = new Map(triggerRows.map((row) => [row.table_name, row]));
  for (const name of APPEND_ONLY_TABLES) {
    const row = triggers.get(name);
    const ok = row?.blocks_update === true && row?.blocks_delete === true;
    check(
      `append-only:${name}`,
      ok,
      ok ? "UPDATE and DELETE are blocked" : "history is mutable: missing a BEFORE UPDATE or DELETE trigger"
    );
  }

  // 5. `anon` reaches nothing.
  const anonGrants = await rows(
    db,
    `select table_name, privilege_type
       from information_schema.role_table_grants
      where grantee = 'anon' and table_schema = 'public'`
  );
  check(
    "grants:anon",
    anonGrants.length === 0,
    anonGrants.length === 0
      ? "anon holds no table privilege"
      : anonGrants.map((row) => `${row.privilege_type} on ${row.table_name}`).join(", ")
  );

  // 6. The helper functions that decide visibility run with the privileges they were designed for.
  const functionRows = await rows(
    db,
    `select p.proname as name, p.prosecdef as secdef
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in (${quoted(SECURITY_DEFINER_FUNCTIONS)})`
  );
  const functions = new Map(functionRows.map((row) => [row.name, row.secdef]));
  const notSecDef = SECURITY_DEFINER_FUNCTIONS.filter((name) => functions.get(name) !== true);
  check(
    "functions:security-definer",
    notSecDef.length === 0,
    notSecDef.length === 0
      ? `${SECURITY_DEFINER_FUNCTIONS.length} helper(s) are SECURITY DEFINER`
      : `not SECURITY DEFINER (or missing): ${notSecDef.join(", ")}`
  );

  return {
    ok: checks.every((entry) => entry.status === "pass"),
    checks,
    migrations
  };
}
