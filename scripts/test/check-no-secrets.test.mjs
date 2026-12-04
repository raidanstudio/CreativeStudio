import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { main, scanContent } from "../check-no-secrets.mjs";

const rules = (content) => scanContent("fixture.env", content).map((issue) => issue.rule);

const githubToken = ["gh", "p_", "a".repeat(24)].join("");
const fineGrainedToken = ["github", "_pat_", "b".repeat(24)].join("");

const temporaryDirectories = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("scanContent", () => {
  it("flags a github classic token", () => {
    expect(rules(`GITHUB_TOKEN=${githubToken}`)).toContain("populated-secret-assignment");
    expect(rules(`value = ${githubToken}`)).toContain("github-classic-token");
  });

  it("flags a fine-grained github token", () => {
    expect(rules(`token: ${fineGrainedToken}`)).toContain("github-fine-grained-token");
  });

  it("flags a database URL carrying credentials", () => {
    const line = ["DATABASE_URL=", "postgres", "://user:hunter2@db.example.com:5432/postgres"].join("");

    expect(rules(line)).toContain("connection-string-credentials");
  });

  it("flags an opaque service-role key", () => {
    expect(rules("SUPABASE_SERVICE_ROLE_KEY=abc123def456")).toContain(
      "populated-key-assignment"
    );
  });

  it("flags a generic encryption key of credential length", () => {
    expect(rules("ENCRYPTION_KEY=0123456789abcdef0123456789abcdef")).toContain(
      "populated-key-assignment"
    );
  });

  it("flags a PEM private key header", () => {
    const header = ["-----BEGIN ", "RSA PRIVATE KEY", "-----"].join("");

    expect(rules(header)).toContain("private-key-block");
  });

  it("does not flag the placeholder conventions used by .env.example", () => {
    const content = [
      "DATABASE_URL=__SET_ME__",
      "SUPABASE_SECRET_KEY=__SET_ME__",
      "AUTH_SECRET=<set-in-platform>",
      "ENCRYPTION_KEY=${ENCRYPTION_KEY}",
      "VERCEL_TOKEN=",
      "LINEAR_TEAM_KEY=RAI",
      "R2_BUCKET_PRIVATE=studio"
    ].join("\n");

    expect(scanContent(".env.example", content)).toEqual([]);
  });

  it("does not flag prose or URLs without credentials", () => {
    const content = [
      "See https://raidanstudio.com/docs for details.",
      "Set BILLING_POLICY to free_only before starting.",
      "PUBLIC_API_URL=https://api.raidanstudio.com"
    ].join("\n");

    expect(scanContent("README.md", content)).toEqual([]);
  });

  it("accepts the repository's own .env.example", () => {
    const content = readFileSync(path.resolve(".env.example"), "utf8");

    expect(scanContent(".env.example", content)).toEqual([]);
  });
});

describe("main", () => {
  it("exits 0 on a clean file", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "secrets-clean-"));
    temporaryDirectories.push(directory);
    const file = path.join(directory, "clean.env");
    writeFileSync(file, "BILLING_POLICY=free_only\n");

    expect(main(["--path", file])).toBe(0);
  });

  it("exits 1 on a leaked credential and never prints the value", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "secrets-leak-"));
    temporaryDirectories.push(directory);
    const file = path.join(directory, "leak.env");
    writeFileSync(file, `GITHUB_TOKEN=${githubToken}\n`);

    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(main(["--path", file])).toBe(1);
    const printed = errors.mock.calls.flat().join(" ");
    expect(printed).toContain("populated-secret-assignment");
    expect(printed).not.toContain(githubToken);
  });

  it("reports an oversized file instead of skipping it silently", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "secrets-large-"));
    temporaryDirectories.push(directory);
    const file = path.join(directory, "large.txt");
    writeFileSync(file, "x".repeat(2 * 1024 * 1024 + 1));

    const warnings = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(main(["--path", file])).toBe(0);
    expect(warnings.mock.calls.flat().join(" ")).toContain("not scanned");
  });
});
