/**
 * Shared CLI plumbing for the database scripts: argument parsing and a `pg` client factory.
 * The connection string is never logged, echoed, or embedded in an error message.
 */

import { Client } from "pg";

/**
 * @param {string[]} argv
 * @returns {{url?: string, dir?: string, dryRun: boolean, json: boolean, help: boolean}}
 */
export function parseArgs(argv) {
  const flags = { dryRun: false, json: false, help: false };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dry-run") {
      flags.dryRun = true;
    } else if (arg === "--json") {
      flags.json = true;
    } else if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else if (arg === "--url" || arg === "--dir") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`${arg} needs a value`);
      }
      if (arg === "--url") flags.url = value;
      else flags.dir = value;
      index += 1;
    } else if (arg.startsWith("--url=")) {
      flags.url = arg.slice("--url=".length);
    } else if (arg.startsWith("--dir=")) {
      flags.dir = arg.slice("--dir=".length);
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }

  return flags;
}

/**
 * Supabase refuses non-TLS connections, and a bare `pg` client would try plaintext and produce a
 * confusing handshake error. Default to verified TLS for Supabase hosts when the URL does not say.
 * @param {string} connectionString
 */
export function needsVerifiedTls(connectionString) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    return false;
  }
  if (parsed.searchParams.has("sslmode")) return false;
  return /\.supabase\.(co|com)$/.test(parsed.hostname);
}

/**
 * @param {string} connectionString
 * @returns {Client}
 */
export function createClient(connectionString) {
  const options = {
    connectionString,
    application_name: "raidan-db-script"
  };
  if (needsVerifiedTls(connectionString)) {
    options.ssl = { rejectUnauthorized: true };
  }
  return new Client(options);
}

/**
 * Resolves the connection string from an explicit flag or the environment, without ever
 * returning it in an error message.
 * @param {{url?: string}} flags
 */
export function resolveConnectionString(flags) {
  const value = flags.url ?? process.env.DATABASE_URL;
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("no database connection: pass --url or set DATABASE_URL");
  }
  return value;
}
