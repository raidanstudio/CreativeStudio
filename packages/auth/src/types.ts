/**
 * Token verification and authorization vocabulary.
 *
 * Nothing here trusts a claim before the signature is verified, and nothing
 * treats a missing configuration as permissive. The caller (the API) decides
 * what to do with a failure; this module only classifies it.
 */

/** A verified caller. Built only after the signature and time checks pass. */
export type Actor = {
  /** JWT `sub`: the user id. */
  subject: string;
  /** Tenant the token is scoped to, when the issuer includes one. */
  tenantId: string | null;
  /** Granted scopes, normalized from `scope` and `scopes`. */
  scopes: string[];
  /** JWT `jti`, used for replay detection. */
  tokenId: string | null;
  /** Expiry in epoch seconds. */
  expiresAt: number;
};

export type AuthFailureCode =
  | "MALFORMED_TOKEN"
  | "UNSUPPORTED_ALGORITHM"
  | "UNKNOWN_KEY"
  | "BAD_SIGNATURE"
  | "TOKEN_EXPIRED"
  | "TOKEN_NOT_YET_VALID"
  | "TOKEN_TOO_OLD"
  | "WRONG_ISSUER"
  | "WRONG_AUDIENCE"
  | "MISSING_SUBJECT"
  | "MISSING_EXPIRY";

export type VerifyResult = { ok: true; actor: Actor } | { ok: false; code: AuthFailureCode };

export type VerifyOptions = {
  /** Exact `iss` the token must carry. */
  issuer: string;
  /** Audience the token must be addressed to. */
  audience: string;
  /** Shared secret for HS256 (the Supabase project JWT secret). */
  secret?: string;
  /** Verification keys by `kid` for RS256/ES256. */
  keys?: Record<string, CryptoKey>;
  /** Clock override for tests; epoch milliseconds. */
  now?: number;
  /** Tolerated clock difference, in seconds. Defaults to 60. */
  clockSkewSeconds?: number;
  /** Refuse a token whose `iat` is older than this, in seconds. */
  maxTokenAgeSeconds?: number;
};
