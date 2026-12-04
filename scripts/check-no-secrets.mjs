#!/usr/bin/env node
// Fails when a tracked file looks like it contains a credential.
// Prints file:line and the rule name only — never the matched value.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_BYTES = 2 * 1024 * 1024;

const SKIP_DIRS = ["node_modules/", "coverage/", "dist/", ".wrangler/"];
const SKIP_FILES = new Set(["package-lock.json"]);
const SKIP_EXTENSIONS = new Set([
  ".lock",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".ico",
  ".pdf",
  ".zip",
  ".gz",
  ".woff",
  ".woff2"
]);

/** A value this scanner accepts as "not a credential". */
const PLACEHOLDER = /^(?:<[^>]*>|\$\{[^}]*\}|__SET_ME__|SET_ME|CHANGEME|example)$/i;

function valueOf(line) {
  const index = line.indexOf("=");
  const raw = index === -1 ? line : line.slice(index + 1);
  return raw.trim().replace(/^['"]|['"]$/g, "");
}

function isPlaceholder(line) {
  const value = valueOf(line);
  if (value === "") return true;
  if (value.includes("__SET_ME__")) return true;
  if (value.includes("${")) return true;
  return PLACEHOLDER.test(value);
}

export const RULES = [
  { name: "private-key-block", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "github-fine-grained-token", pattern: /github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "github-classic-token", pattern: /gh[pousr]_[A-Za-z0-9]{20,}/ },
  { name: "openai-style-key", pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: "supabase-secret-key", pattern: /\bsb_secret_[A-Za-z0-9_-]{10,}/ },
  { name: "jwt", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./ },
  {
    name: "connection-string-credentials",
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i,
    inspect: (line) => !isPlaceholder(line)
  },
  {
    name: "populated-secret-assignment",
    pattern:
      /^\s*(?:export\s+)?[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|ACCESS_KEY|CREDENTIALS|DSN|DATABASE_URL)[A-Z0-9_]*\s*=/,
    inspect: (line) => !isPlaceholder(line)
  },
  {
    // Short identifiers such as LINEAR_TEAM_KEY=RAI are not credentials;
    // a real key is at least 12 characters.
    name: "populated-key-assignment",
    pattern: /^\s*(?:export\s+)?[A-Z][A-Z0-9_]*KEY[A-Z0-9_]*\s*=/,
    inspect: (line) => !isPlaceholder(line) && valueOf(line).length >= 12
  }
];

/**
 * Scans one file's text. Pure: no filesystem access, no printing.
 * @returns {{ file: string, line: number, rule: string }[]}
 */
export function scanContent(file, content) {
  if (content.includes("\u0000")) return [];

  const issues = [];
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      if (!rule.pattern.test(line)) continue;
      if (rule.inspect && !rule.inspect(line)) continue;
      issues.push({ file, line: index + 1, rule: rule.name });
    }
  });
  return issues;
}

function trackedFiles() {
  const output = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" });
  return output.split("\0").filter(Boolean);
}

function shouldSkip(file) {
  if (SKIP_FILES.has(file)) return true;
  if (SKIP_DIRS.some((dir) => file.startsWith(dir))) return true;
  return SKIP_EXTENSIONS.has(path.extname(file).toLowerCase());
}

/**
 * Scans explicit paths. Oversized and unreadable files are reported, not
 * silently ignored: a control that skips files without saying so is not a
 * control.
 */
export function scanFiles(files) {
  const issues = [];
  const skipped = [];
  let scanned = 0;

  for (const file of files) {
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      skipped.push({ file, reason: "unreadable" });
      continue;
    }
    if (!stat.isFile()) continue;
    if (stat.size > MAX_BYTES) {
      skipped.push({ file, reason: "larger than 2 MB" });
      continue;
    }

    scanned += 1;
    issues.push(...scanContent(file, fs.readFileSync(file, "utf8")));
  }

  return { issues, skipped, scanned };
}

export function main(argv = process.argv.slice(2)) {
  const pathIndex = argv.indexOf("--path");
  const files =
    pathIndex >= 0 && argv[pathIndex + 1]
      ? argv.slice(pathIndex + 1).filter((arg) => !arg.startsWith("--"))
      : trackedFiles().filter((file) => !shouldSkip(file));

  const { issues, skipped, scanned } = scanFiles(files);

  for (const entry of skipped) {
    console.warn(`${entry.file}: not scanned (${entry.reason})`);
  }

  if (issues.length === 0) {
    console.log(`No credential-shaped content in ${scanned} file(s).`);
    return 0;
  }

  for (const issue of issues) {
    console.error(`${issue.file}:${issue.line} [${issue.rule}]`);
  }
  console.error(`${issues.length} finding(s). Values were not printed.`);
  return 1;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  process.exit(main());
}
