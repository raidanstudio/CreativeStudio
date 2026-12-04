#!/usr/bin/env node
// Fails when a tracked file looks like it contains a credential.
// Prints file:line and the rule name only — never the matched value.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = ["node_modules/", "docs/", "prompts/", "coverage/", "dist/"];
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
const MAX_BYTES = 2 * 1024 * 1024;

const RULES = [
  { name: "private-key-block", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "github-fine-grained-token", pattern: /github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "github-classic-token", pattern: /gh[pousr]_[A-Za-z0-9]{20,}/ },
  { name: "openai-style-key", pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: "jwt", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./ },
  {
    name: "populated-secret-assignment",
    pattern:
      /^\s*(?:export\s+)?[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|ACCESS_KEY)[A-Z0-9_]*\s*=\s*(?:"[^"]+"|'[^']+'|[^\s#]+)/m,
    inspect: (line) => {
      const value = line.slice(line.indexOf("=") + 1).trim().replace(/^['"]|['"]$/g, "");
      if (value === "") return false;
      if (value.includes("__SET_ME__")) return false;
      if (value.includes("${{")) return false;
      return true;
    }
  }
];

function trackedFiles() {
  const output = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" });
  return output.split("\0").filter(Boolean);
}

function shouldSkip(file) {
  if (SKIP_FILES.has(file)) return true;
  if (SKIP_DIRS.some((dir) => file.startsWith(dir))) return true;
  return SKIP_EXTENSIONS.has(path.extname(file).toLowerCase());
}

function scanFile(file, issues) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return;
  }
  if (!stat.isFile() || stat.size > MAX_BYTES) return;

  const content = fs.readFileSync(file, "utf8");
  if (content.includes("\u0000")) return;

  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      const match = rule.pattern.exec(line);
      if (!match) continue;
      if (rule.inspect && !rule.inspect(line)) continue;
      issues.push({ file, line: index + 1, rule: rule.name });
    }
  });
}

function main() {
  const args = process.argv.slice(2);
  const pathIndex = args.indexOf("--path");
  const files =
    pathIndex >= 0 && args[pathIndex + 1]
      ? args.slice(pathIndex + 1).filter((arg) => !arg.startsWith("--"))
      : trackedFiles().filter((file) => !shouldSkip(file));

  const issues = [];
  for (const file of files) scanFile(file, issues);

  if (issues.length === 0) {
    console.log(`No credential-shaped content in ${files.length} file(s).`);
    return 0;
  }

  for (const issue of issues) {
    console.error(`${issue.file}:${issue.line} [${issue.rule}]`);
  }
  console.error(`${issues.length} finding(s). Values were not printed.`);
  return 1;
}

process.exit(main());
