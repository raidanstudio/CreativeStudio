export const AUTH_VERSION = "0.1.0";

export { importJwks, verifyJwt } from "./jwt.ts";
export { hasScope, missingScopes } from "./scopes.ts";
export { InMemoryReplayGuard } from "./replay.ts";
export type { Actor, AuthFailureCode, VerifyOptions, VerifyResult } from "./types.ts";
