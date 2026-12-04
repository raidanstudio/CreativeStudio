import type { Env } from "../src/app.ts";
import { createApp, type AppOptions } from "../src/app.ts";
import { createMemoryAuditSink } from "../src/audit.ts";

export const TEST_ISSUER = "https://test.supabase.co/auth/v1";
export const TEST_AUDIENCE = "authenticated";
export const TEST_SECRET = "test-secret-value-not-a-real-credential";
export const TEST_NOW = 1_800_000_000_000;
export const TEST_NOW_SECONDS = Math.floor(TEST_NOW / 1000);

/** A complete, zero-cost, auth-configured environment. */
export function authEnv(overrides: Partial<Env> = {}): Env {
  return {
    BILLING_POLICY: "free_only",
    AUTH_ISSUER: TEST_ISSUER,
    AUTH_AUDIENCE: TEST_AUDIENCE,
    AUTH_SECRET: TEST_SECRET,
    ...overrides
  };
}

const encode = (value: unknown): string =>
  Buffer.from(new TextEncoder().encode(JSON.stringify(value))).toString("base64url");

export type MintOptions = {
  claims?: Record<string, unknown>;
  header?: Record<string, unknown>;
  secret?: string;
  nowSeconds?: number;
};

/**
 * Mints a short-lived HS256 token for tests. Never a hard-coded token: a fixture
 * that outlives the test is a credential waiting to be committed.
 */
export async function mintToken(options: MintOptions = {}): Promise<string> {
  const nowSeconds = options.nowSeconds ?? TEST_NOW_SECONDS;
  const claims = {
    sub: "user-1",
    iss: TEST_ISSUER,
    aud: TEST_AUDIENCE,
    exp: nowSeconds + 300,
    iat: nowSeconds,
    ...options.claims
  };
  const header = options.header ?? { alg: "HS256", typ: "JWT" };
  const head = encode(header);
  const body = encode(claims);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(options.secret ?? TEST_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${head}.${body}`)
  );
  return `${head}.${body}.${Buffer.from(new Uint8Array(signature)).toString("base64url")}`;
}

export const bearer = (token: string): Record<string, string> => ({
  authorization: `Bearer ${token}`
});

/**
 * An app with a fixed clock and a memory audit sink, so a test asserts records
 * instead of printing them and never depends on wall-clock time.
 */
export function testApp(options: AppOptions = {}) {
  return createApp({ audit: createMemoryAuditSink(), now: () => TEST_NOW, ...options });
}
