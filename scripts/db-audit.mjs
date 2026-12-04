#!/usr/bin/env node
/**
 * Post-apply audit. Run this after `db:migrate` and before any API points at the database.
 *
 *   npm run db:audit
 *   npm run db:audit -- --json
 *
 * Exit codes: 0 every check passed, 1 at least one check failed, 2 usage/connection error.
 */

import { DEFAULT_MIGRATIONS_DIR } from "./lib/migrate.mjs";
import { runAudit } from "./lib/db-audit.mjs";
import { createClient, parseArgs, resolveConnectionString } from "./lib/connect.mjs";

const HELP = `Usage: node scripts/db-audit.mjs [--url <connection-string>] [--dir <path>] [--json]

  --url   PostgreSQL connection string (default: DATABASE_URL). Add ?sslmode=require for Supabase.
  --dir   migrations directory (default: ${DEFAULT_MIGRATIONS_DIR})
  --json  print a machine-readable report

Checks: migration drift and pending files, RLS on every table, a policy per table, no binary
columns, append-only triggers, no anon grants, SECURITY DEFINER helpers.`;

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log(HELP);
    return 0;
  }

  const connectionString = resolveConnectionString(flags);
  const client = createClient(connectionString);
  await client.connect();

  try {
    const report = await runAudit({
      db: { query: (sql, params) => client.query(sql, params), exec: (sql) => client.query(sql) },
      dir: flags.dir ?? DEFAULT_MIGRATIONS_DIR
    });

    if (flags.json) {
      console.log(JSON.stringify(report, null, 2));
      return report.ok ? 0 : 1;
    }

    for (const check of report.checks) {
      const mark = check.status === "pass" ? "PASS" : "FAIL";
      console.log(`${mark}  ${check.id.padEnd(34)} ${check.detail}`);
    }
    console.log("");
    console.log(
      `${report.migrations.applied}/${report.migrations.total} migration(s) applied; ` +
        `${report.ok ? "all checks passed" : "audit FAILED"}`
    );
    return report.ok ? 0 : 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`audit failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }
);
