import type { Actor } from "./types.ts";

/**
 * Checks one scope against what the token grants.
 *
 * `*` grants everything and `prefix:*` grants that prefix. Anything else is an
 * exact match: a token carrying `studio:read` does not satisfy `studio:write`.
 */
export function hasScope(actor: Actor, required: string): boolean {
  if (required === "") return true;
  for (const granted of actor.scopes) {
    if (granted === "*" || granted === required) return true;
    if (granted.endsWith(":*") && required.startsWith(granted.slice(0, -1))) return true;
  }
  return false;
}

/** Every requirement the token does not satisfy, in request order. */
export function missingScopes(actor: Actor, required: readonly string[]): string[] {
  return required.filter((scope) => !hasScope(actor, scope));
}
