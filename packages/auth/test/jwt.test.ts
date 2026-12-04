import { describe, expect, it } from "vitest";
import { importJwks, verifyJwt } from "../src/jwt.ts";

const ISSUER = "https://example.supabase.co/auth/v1";
const AUDIENCE = "authenticated";
const SECRET = "test-secret-value-not-a-real-credential";
const NOW = 1_800_000_000_000;
const NOW_SECONDS = Math.floor(NOW / 1000);

const encode = (value: unknown): string =>
  Buffer.from(new TextEncoder().encode(JSON.stringify(value))).toString("base64url");

const baseClaims = (): Record<string, unknown> => ({
  sub: "user-1",
  iss: ISSUER,
  aud: AUDIENCE,
  exp: NOW_SECONDS + 300,
  iat: NOW_SECONDS
});

async function signHs256(
  claims: Record<string, unknown>,
  header: Record<string, unknown> = { alg: "HS256", typ: "JWT" },
  secret = SECRET
): Promise<string> {
  const head = encode(header);
  const body = encode(claims);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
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

const options = () => ({
  issuer: ISSUER,
  audience: AUDIENCE,
  secret: SECRET,
  now: NOW
});

describe("verifyJwt", () => {
  it("accepts a well-formed HS256 token", async () => {
    const result = await verifyJwt(await signHs256(baseClaims()), options());

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.actor.subject).toBe("user-1");
      expect(result.actor.expiresAt).toBe(NOW_SECONDS + 300);
      expect(result.actor.tokenId).toBeNull();
    }
  });

  it("rejects a token with alg none", async () => {
    const token = `${encode({ alg: "none", typ: "JWT" })}.${encode(baseClaims())}.`;

    const result = await verifyJwt(token, options());

    expect(result).toEqual({ ok: false, code: "UNSUPPORTED_ALGORITHM" });
  });

  it("rejects RS256 when only an HS256 secret is configured", async () => {
    const token = await signHs256(baseClaims(), { alg: "RS256", kid: "missing" });

    const result = await verifyJwt(token, options());

    expect(result).toEqual({ ok: false, code: "UNKNOWN_KEY" });
  });

  it("rejects a tampered payload", async () => {
    const token = await signHs256(baseClaims());
    const [head, , signature] = token.split(".") as [string, string, string];
    const tampered = encode({ ...baseClaims(), sub: "someone-else" });

    const result = await verifyJwt(`${head}.${tampered}.${signature}`, options());

    expect(result).toEqual({ ok: false, code: "BAD_SIGNATURE" });
  });

  it("rejects an expired token beyond the skew window", async () => {
    const token = await signHs256({ ...baseClaims(), exp: NOW_SECONDS - 120 });

    const result = await verifyJwt(token, options());

    expect(result).toEqual({ ok: false, code: "TOKEN_EXPIRED" });
  });

  it("accepts a token that expired inside the skew window", async () => {
    const token = await signHs256({ ...baseClaims(), exp: NOW_SECONDS - 30 });

    const result = await verifyJwt(token, options());

    expect(result.ok).toBe(true);
  });

  it("accepts a token expiring exactly now", async () => {
    const token = await signHs256({ ...baseClaims(), exp: NOW_SECONDS });

    const result = await verifyJwt(token, options());

    expect(result.ok).toBe(true);
  });

  it("rejects a token that is not yet valid", async () => {
    const token = await signHs256({ ...baseClaims(), nbf: NOW_SECONDS + 300 });

    const result = await verifyJwt(token, options());

    expect(result).toEqual({ ok: false, code: "TOKEN_NOT_YET_VALID" });
  });

  it("rejects a token with no expiry instead of treating it as eternal", async () => {
    const { exp, ...withoutExpiry } = baseClaims();
    void exp;

    const result = await verifyJwt(await signHs256(withoutExpiry), options());

    expect(result).toEqual({ ok: false, code: "MISSING_EXPIRY" });
  });

  it("rejects the wrong issuer", async () => {
    const token = await signHs256({ ...baseClaims(), iss: "https://attacker.example" });

    const result = await verifyJwt(token, options());

    expect(result).toEqual({ ok: false, code: "WRONG_ISSUER" });
  });

  it("rejects an audience array that omits this service", async () => {
    const token = await signHs256({ ...baseClaims(), aud: ["other-service"] });

    const result = await verifyJwt(token, options());

    expect(result).toEqual({ ok: false, code: "WRONG_AUDIENCE" });
  });

  it("accepts an audience array that contains this service", async () => {
    const token = await signHs256({ ...baseClaims(), aud: ["other-service", AUDIENCE] });

    const result = await verifyJwt(token, options());

    expect(result.ok).toBe(true);
  });

  it("rejects a missing subject", async () => {
    const { sub, ...withoutSubject } = baseClaims();
    void sub;

    const result = await verifyJwt(await signHs256(withoutSubject), options());

    expect(result).toEqual({ ok: false, code: "MISSING_SUBJECT" });
  });

  it("normalizes a space-delimited scope string", async () => {
    const token = await signHs256({ ...baseClaims(), scope: "studio:read  agents:read " });

    const result = await verifyJwt(token, options());

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.actor.scopes).toEqual(["studio:read", "agents:read"]);
  });

  it("reads the tenant from app_metadata", async () => {
    const token = await signHs256({
      ...baseClaims(),
      app_metadata: { tenant_id: "tenant-7" }
    });

    const result = await verifyJwt(token, options());

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.actor.tenantId).toBe("tenant-7");
  });

  it("verifies an RS256 token against an imported JWK", async () => {
    const pair = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256"
      },
      true,
      ["sign", "verify"]
    );
    const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const keys = await importJwks({ keys: [{ ...publicJwk, kid: "key-1" }] }, "RS256");

    const head = encode({ alg: "RS256", kid: "key-1", typ: "JWT" });
    const body = encode(baseClaims());
    const signature = await crypto.subtle.sign(
      { name: "RSASSA-PKCS1-v1_5" },
      pair.privateKey,
      new TextEncoder().encode(`${head}.${body}`)
    );
    const token = `${head}.${body}.${Buffer.from(new Uint8Array(signature)).toString("base64url")}`;

    const result = await verifyJwt(token, {
      issuer: ISSUER,
      audience: AUDIENCE,
      keys,
      now: NOW
    });

    expect(result.ok).toBe(true);
  });

  it("classifies garbage as malformed rather than throwing", async () => {
    for (const token of ["", "not-a-token", "a.b", "a.b.c.d", "...."]) {
      const result = await verifyJwt(token, options());
      expect(result.ok).toBe(false);
    }
  });
});
