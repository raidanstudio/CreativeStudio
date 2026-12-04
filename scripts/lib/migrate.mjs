/**
 * Ordered, checksummed, transactional migration runner.
 *
 * It is deliberately database-agnostic: the CLI passes a `pg` client, the tests pass PGlite. The
 * only contract is `{ exec(sql), query(sql, params) }`.
 *
 * Two properties matter more than speed:
 *   * a file that has been applied can never change silently — its checksum is compared on every
 *     run, so editing history is a hard error and the fix is a new migration;
 *   * line endings are normalized before hashing, because the same repository is checked out with
 *     CRLF on Windows and LF in CI. Without this, a Windows developer sees false drift.
 */

import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const FILE_PATTERN = /^(\d{4})_([a-z0-9_]+)\.sql$/;

export const DEFAULT_MIGRATIONS_DIR = "db/migrations";
export const HISTORY_TABLE = "public.schema_migrations";

export class MigrationError extends Error {
  name = "MigrationError";
}

export class MigrationDriftError extends MigrationError {
  name = "MigrationDriftError";
  /** @param {Array<{version: string, reason: string}>} drift */
  constructor(drift) {
    super(
      `migration history drifted (${drift.map((entry) => `${entry.version}: ${entry.reason}`).join("; ")})`
    );
    this.drift = drift;
  }
}

/** @param {string} sql */
export function normalizeSql(sql) {
  return sql.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

/** @param {string} sql */
export function checksumOf(sql) {
  return createHash("sha256").update(normalizeSql(sql), "utf8").digest("hex");
}

/**
 * @param {string} dir
 * @returns {Promise<Array<{version: string, name: string, filename: string, sql: string, checksum: string}>>}
 */
export async function loadMigrations(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    throw new MigrationError(`cannot read migrations directory ${dir}: ${messageOf(error)}`);
  }

  const files = entries
    .filter((entry) => entry.isFile() && FILE_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .toSorted();

  const migrations = [];
  const seen = new Set();

  for (const filename of files) {
    const match = FILE_PATTERN.exec(filename);
    if (match === null) continue;
    const version = match[1];
    const name = match[2];
    if (seen.has(version)) {
      throw new MigrationError(`duplicate migration version ${version} (${filename})`);
    }
    seen.add(version);
    const sql = await readFile(join(dir, filename), "utf8");
    if (normalizeSql(sql).trim().length === 0) {
      throw new MigrationError(`migration ${filename} is empty`);
    }
    migrations.push({ version, name, filename, sql, checksum: checksumOf(sql) });
  }

  if (migrations.length === 0) {
    throw new MigrationError(`no migrations found in ${dir}`);
  }

  return migrations;
}

/** The runner owns its own bookkeeping table, so a fresh database needs no manual step. */
export async function ensureHistory(db) {
  await db.exec(`
    create table if not exists ${HISTORY_TABLE} (
      version text primary key,
      name text not null,
      checksum text not null,
      applied_at timestamptz not null default now()
    );
  `);
  // Deny-by-default like every other table; the migration owner bypasses RLS.
  await db.exec(`alter table ${HISTORY_TABLE} enable row level security;`);
}

/** @returns {Promise<Map<string, {name: string, checksum: string}>>} */
export async function readApplied(db) {
  const result = await db.query(
    `select version, name, checksum from ${HISTORY_TABLE} order by version`
  );
  return new Map(result.rows.map((row) => [row.version, { name: row.name, checksum: row.checksum }]));
}

/**
 * Pure comparison of files on disk against applied history.
 * @param {Array<{version: string, checksum: string, filename: string}>} migrations
 * @param {Map<string, {name: string, checksum: string}>} applied
 */
export function detectDrift(migrations, applied) {
  const byVersion = new Map(migrations.map((migration) => [migration.version, migration]));
  const drift = [];

  for (const [version, record] of applied) {
    const file = byVersion.get(version);
    if (file === undefined) {
      drift.push({ version, reason: "applied but the file is gone" });
      continue;
    }
    if (file.checksum !== record.checksum) {
      drift.push({ version, reason: `checksum changed (${record.checksum.slice(0, 12)} -> ${file.checksum.slice(0, 12)})` });
    }
  }

  const pending = migrations.filter((migration) => !applied.has(migration.version));
  return { drift, pending };
}

/**
 * Applies every pending migration in its own transaction.
 * @param {{
 *   db: {exec: (sql: string) => Promise<unknown>, query: (sql: string, params?: unknown[]) => Promise<{rows: any[]}>},
 *   dir?: string,
 *   dryRun?: boolean,
 *   logger?: (line: string) => void
 * }} options
 */
export async function applyMigrations({ db, dir = DEFAULT_MIGRATIONS_DIR, dryRun = false, logger }) {
  const migrations = await loadMigrations(dir);
  await ensureHistory(db);
  const applied = await readApplied(db);
  const { drift, pending } = detectDrift(migrations, applied);

  if (drift.length > 0) {
    throw new MigrationDriftError(drift);
  }

  const done = [];
  for (const migration of pending) {
    if (dryRun) {
      logger?.(`would apply ${migration.filename}`);
      continue;
    }

    await db.exec("begin");
    try {
      await db.exec(migration.sql);
      await db.query(
        `insert into ${HISTORY_TABLE} (version, name, checksum) values ($1, $2, $3)`,
        [migration.version, migration.name, migration.checksum]
      );
      await db.exec("commit");
    } catch (error) {
      try {
        await db.exec("rollback");
      } catch {
        // The transaction is already aborted; the original error is the useful one.
      }
      throw new MigrationError(
        `migration ${migration.filename} failed: ${messageOf(error)}`
      );
    }
    done.push({ version: migration.version, name: migration.name, checksum: migration.checksum });
    logger?.(`applied ${migration.filename}`);
  }

  return {
    total: migrations.length,
    alreadyApplied: migrations.length - pending.length,
    applied: done,
    pending: pending.map((migration) => ({ version: migration.version, filename: migration.filename })),
    dryRun
  };
}

/** @param {unknown} error */
export function messageOf(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}
