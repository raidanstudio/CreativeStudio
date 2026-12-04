import type { Actor, AuthFailureCode, VerifyOptions, VerifyResult } from "./types.ts";

/** The only algorithms this service will verify. `none` is not among them. */
const ALGORITHMS = ["HS256", "RS256", "ES256"] as const;
type Algorithm = (typeof ALGORITHMS)[number];

const DEFAULT_SKEW_SECONDS = 60;

function fail(code: AuthFailureCode): VerifyResult {
  return { ok: false, code };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Decodes one base64url segment. Returns `undefined` instead of throwing so a
 * hostile token is a classified failure, not a 500.
 */
function decodeSegment(segment: string): unknown {
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}

function decodeBytes(segment: string): Uint8Array<ArrayBuffer> | null {
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    return toBytes(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch {
    return null;
  }
}

/**
 * Copies bytes into an array backed by a plain `ArrayBuffer`.
 *
 * `crypto.subtle` refuses a view that might sit on a `SharedArrayBuffer`, and
 * TypeScript 7 models that distinction, so the copy is the honest fix.
 */
function toBytes(value: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(value.length);
  copy.set(value);
  return copy;
}

/**
 * Verifies the signature with the key the header names.
 *
 * The algorithm is taken from a fixed allowlist and the key's own type must
 * agree with it, so a token cannot choose a weaker verification path than the
 * deployment configured.
 */
async function verifySignature(
  algorithm: Algorithm,
  header: Record<string, unknown>,
  signed: Uint8Array<ArrayBuffer>,
  signature: Uint8Array<ArrayBuffer>,
  options: VerifyOptions
): Promise<true | AuthFailureCode> {
  if (algorithm === "HS256") {
    const secret = options.secret;
    if (typeof secret !== "string" || secret.length === 0) return "UNKNOWN_KEY";
    const key = await crypto.subtle.importKey(
      "raw",
      toBytes(new TextEncoder().encode(secret)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify("HMAC", key, signature, signed);
    return valid ? true : "BAD_SIGNATURE";
  }

  const kid = header.kid;
  if (typeof kid !== "string" || kid === "") return "UNKNOWN_KEY";
  const key = options.keys?.[kid];
  if (key === undefined) return "UNKNOWN_KEY";

  const expected = algorithm === "RS256" ? "RSASSA-PKCS1-v1_5" : "ECDSA";
  if (key.algorithm.name !== expected) return "UNSUPPORTED_ALGORITHM";

  const valid =
    algorithm === "RS256"
      ? await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, key, signature, signed)
      : await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, signed);
  return valid ? true : "BAD_SIGNATURE";
}

/** `aud` is a string in some issuers and an array in others. Both are accepted. */
function audienceMatches(audience: unknown, expected: string): boolean {
  if (typeof audience === "string") return audience === expected;
  if (Array.isArray(audience)) return audience.some((entry) => entry === expected);
  return false;
}

/** Supabase sends `scope` as a space-delimited string; other issuers send an array. */
function readScopes(payload: Record<string, unknown>): string[] {
  const scopes = new Set<string>();
  if (typeof payload.scope === "string") {
    for (const scope of payload.scope.split(/\s+/)) {
      if (scope !== "") scopes.add(scope);
    }
  }
  if (Array.isArray(payload.scopes)) {
    for (const scope of payload.scopes) {
      if (typeof scope === "string" && scope !== "") scopes.add(scope);
    }
  }
  return [...scopes];
}

function readTenantId(payload: Record<string, unknown>): string | null {
  const direct = payload.tenant_id;
  if (typeof direct === "string" && direct !== "") return direct;
  const metadata = payload.app_metadata;
  if (isRecord(metadata)) {
    const nested = metadata.tenant_id;
    if (typeof nested === "string" && nested !== "") return nested;
  }
  return null;
}

/**
 * Verifies a compact JWS and returns the caller it proves.
 *
 * Order is deliberate: parse, allowlist the algorithm, verify the signature,
 * then read the claims. A claim is never consulted before the signature is
 * known to be valid.
 */
export async function verifyJwt(token: string, options: VerifyOptions): Promise<VerifyResult> {
  if (typeof token !== "string") return fail("MALFORMED_TOKEN");
  const parts = token.split(".");
  if (parts.length !== 3) return fail("MALFORMED_TOKEN");

  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];
  const header = decodeSegment(rawHeader);
  const payload = decodeSegment(rawPayload);
  if (!isRecord(header) || !isRecord(payload)) return fail("MALFORMED_TOKEN");

  const algorithm = header.alg;
  if (typeof algorithm !== "string" || !(ALGORITHMS as readonly string[]).includes(algorithm)) {
    return fail("UNSUPPORTED_ALGORITHM");
  }

  const signature = decodeBytes(rawSignature);
  if (signature === null) return fail("MALFORMED_TOKEN");

  const signed = toBytes(new TextEncoder().encode(`${rawHeader}.${rawPayload}`));
  const verified = await verifySignature(
    algorithm as Algorithm,
    header,
    signed,
    signature,
    options
  );
  if (verified !== true) return fail(verified);

  const nowMs = options.now ?? Date.now();
  const nowSeconds = Math.floor(nowMs / 1000);
  const skew = options.clockSkewSeconds ?? DEFAULT_SKEW_SECONDS;

  const expiresAt = payload.exp;
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) return fail("MISSING_EXPIRY");
  // A token is valid until its expiry plus the tolerated skew, so a client a
  // minute behind does not flap; past that it is expired, not "maybe".
  if (nowSeconds - skew >= expiresAt) return fail("TOKEN_EXPIRED");

  if (typeof payload.nbf === "number" && nowSeconds + skew < payload.nbf) {
    return fail("TOKEN_NOT_YET_VALID");
  }

  if (
    typeof options.maxTokenAgeSeconds === "number" &&
    typeof payload.iat === "number" &&
    nowSeconds - payload.iat > options.maxTokenAgeSeconds + skew
  ) {
    return fail("TOKEN_TOO_OLD");
  }

  if (payload.iss !== options.issuer) return fail("WRONG_ISSUER");
  if (!audienceMatches(payload.aud, options.audience)) return fail("WRONG_AUDIENCE");

  const subject = payload.sub;
  if (typeof subject !== "string" || subject.trim() === "") return fail("MISSING_SUBJECT");

  const actor: Actor = {
    subject,
    tenantId: readTenantId(payload),
    scopes: readScopes(payload),
    tokenId: typeof payload.jti === "string" && payload.jti !== "" ? payload.jti : null,
    expiresAt
  };

  return { ok: true, actor };
}

/**
 * Imports a JWK set into verification keys by `kid`. Kept separate from
 * `verifyJwt` so the API can decide where the JWKS comes from (environment
 * variable, not a network fetch) without the verifier doing I/O.
 */
export async function importJwks(
  jwks: { keys?: Array<Record<string, unknown>> },
  algorithm: "RS256" | "ES256"
): Promise<Record<string, CryptoKey>> {
  const imported: Record<string, CryptoKey> = {};
  const importAlgorithm =
    algorithm === "RS256"
      ? ({ name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const)
      : ({ name: "ECDSA", namedCurve: "P-256" } as const);

  for (const jwk of jwks.keys ?? []) {
    const kid = jwk.kid;
    if (typeof kid !== "string" || kid === "") continue;
    imported[kid] = await crypto.subtle.importKey(
      "jwk",
      jwk as JsonWebKey,
      importAlgorithm,
      false,
      ["verify"]
    );
  }
  return imported;
}
