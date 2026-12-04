import { importJwks, type VerifyOptions } from "@raidan/auth";

/** The environment keys the verifier reads. Kept as a narrow type so this module does not depend on the whole Env. */
export type AuthEnv = {
  AUTH_ISSUER?: string;
  AUTH_AUDIENCE?: string;
  AUTH_SECRET?: string;
  AUTH_JWKS?: string;
};

export type AuthConfig = {
  issuer: string;
  audience: string;
  secret?: string;
  keys?: Record<string, CryptoKey>;
};

export type AuthConfigResult =
  | { ok: true; config: AuthConfig }
  | { ok: false; missing: string[] };

/**
 * Importing a JWK set is not free, and a Worker reuses its isolate. Cached by
 * the raw value, with a small cap so a rotating variable cannot grow the map
 * without bound.
 */
const jwksCache = new Map<string, Promise<Record<string, CryptoKey>>>();
const JWKS_CACHE_MAX = 4;

function importJwkSet(raw: string): Promise<Record<string, CryptoKey>> {
  const cached = jwksCache.get(raw);
  if (cached !== undefined) return cached;

  const pending = (async () => {
    let parsed: { keys?: Array<Record<string, unknown>> };
    try {
      parsed = JSON.parse(raw) as { keys?: Array<Record<string, unknown>> };
    } catch {
      return {};
    }

    const keys = Array.isArray(parsed.keys) ? parsed.keys : [];
    const rsa = keys.filter((key) => key.kty === "RSA");
    const ec = keys.filter((key) => key.kty === "EC");

    const imported: Record<string, CryptoKey> = {};
    if (rsa.length > 0) Object.assign(imported, await importJwks({ keys: rsa }, "RS256"));
    if (ec.length > 0) Object.assign(imported, await importJwks({ keys: ec }, "ES256"));
    return imported;
  })();

  jwksCache.set(raw, pending);
  while (jwksCache.size > JWKS_CACHE_MAX) {
    const oldest = jwksCache.keys().next();
    if (oldest.done === true) break;
    jwksCache.delete(oldest.value);
  }
  return pending;
}

function trimmed(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const result = value.trim();
  return result === "" ? undefined : result;
}

/**
 * Reads the verifier configuration from the environment.
 *
 * Fails closed and names every missing key, so `/readyz` can report precisely
 * what an operator has not set instead of a generic "auth unavailable".
 */
export async function readAuthConfig(env: AuthEnv | undefined): Promise<AuthConfigResult> {
  const issuer = trimmed(env?.AUTH_ISSUER);
  const audience = trimmed(env?.AUTH_AUDIENCE);
  const secret = trimmed(env?.AUTH_SECRET);
  const jwks = trimmed(env?.AUTH_JWKS);

  const missing: string[] = [];
  if (issuer === undefined) missing.push("AUTH_ISSUER");
  if (audience === undefined) missing.push("AUTH_AUDIENCE");
  if (secret === undefined && jwks === undefined) missing.push("AUTH_SECRET");

  if (missing.length > 0 || issuer === undefined || audience === undefined) {
    return { ok: false, missing };
  }

  const config: AuthConfig = { issuer, audience };
  if (secret !== undefined) config.secret = secret;
  if (jwks !== undefined) {
    const keys = await importJwkSet(jwks);
    if (Object.keys(keys).length === 0) return { ok: false, missing: ["AUTH_JWKS"] };
    config.keys = keys;
  }
  return { ok: true, config };
}

/** True when a token could be verified at all. Used by `/readyz`. */
export function isAuthConfigured(env: AuthEnv | undefined): boolean {
  const issuer = trimmed(env?.AUTH_ISSUER);
  const audience = trimmed(env?.AUTH_AUDIENCE);
  const secret = trimmed(env?.AUTH_SECRET);
  const jwks = trimmed(env?.AUTH_JWKS);
  return issuer !== undefined && audience !== undefined && (secret !== undefined || jwks !== undefined);
}

/** Widens the narrow config into the verifier's options type. */
export function toVerifyOptions(config: AuthConfig, now: number): VerifyOptions {
  const options: VerifyOptions = { issuer: config.issuer, audience: config.audience, now };
  if (config.secret !== undefined) options.secret = config.secret;
  if (config.keys !== undefined) options.keys = config.keys;
  return options;
}
