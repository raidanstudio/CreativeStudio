#!/usr/bin/env node
/**
 * Applies db/migrations to a PostgreSQL database (Supabase in production, PGlite in tests).
 *
 *   npm run db:migrate -- --dry-run      list what would run
 *   npm run db:migrate                   apply inside one transaction per file
 *   npm run db:migrate -- --json         machine-readable result
 *
 * The connection string is read from --url or DATABASE_URL and is never printed.
 */

import { applyMigrations, DEFAULT_MIGRATIONS_DIR, messageOf, MigrationDriftError } from "./lib/migrate.mjs";
import { createClient, parseArgs, resolveConnectionString } from "./lib/connect.mjs";

const HELP = `Usage: node scripts/db-migrate.mjs [--url <connection-string>] [--dir <path>] [--dry-run] [--json]

  --url      PostgreSQL connection string (default: DATABASE_URL). Add ?sslmode=require for Supabase.
  --dir      migrations directory (default: ${DEFAULT_MIGRATIONS_DIR})
  --dry-run  list pending migrations without applying them
  --json     print a machine-readable result

Exit codes: 0 success, 1 failure, 3 migration history drift.`;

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
    const db = {
      exec: (sql) => client.query(sql),
      query: (sql, params) => client.query(sql, params)
    };
    const result = await applyMigrations({
      db,
      dir: flags.dir ?? DEFAULT_MIGRATIONS_DIR,
      dryRun: flags.dryRun,
      logger: flags.json ? undefined : (line) => console.log(line)
    });

    if (flags.json) {
      console.log(JSON.stringify({
        ok: true,
        dryRun: result.dryRun,
        total: result.total,
        applied: result.applied.map((migration) => migration.version),
        pending: result.pending.map((migration) => migration.version)
      }));
    } else {
      const verb = flags.dryRun ? "pending" : "applied";
      console.log(`${verb}: ${flags.dryRun ? result.pending.length : result.applied.length} of ${result.total} migration(s)`);
      if (!flags.dryRun && result.applied.length === 0) {
        console.log("schema is up to date");
      }
    }
    return 0;
  } finally {
    await client.end().catch(() => {});
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    if (error instanceof MigrationDriftError) {
      console.error(`drift: ${error.message}`);
      console.error("Refusing to run. Restore the applied file, or add a new migration for the change.");
      process.exit(3);
    }
    console.error(`migration failed: ${messageOf(error)}`);
    process.exit(1);
  }
);
