import { describe, expect, it } from "vitest";
import { hasScope, missingScopes } from "../src/scopes.ts";
import type { Actor } from "../src/types.ts";

const actor = (scopes: string[]): Actor => ({
  subject: "user-1",
  tenantId: null,
  scopes,
  tokenId: null,
  expiresAt: 1_800_000_000
});

describe("scopes", () => {
  it("matches an exact scope", () => {
    expect(hasScope(actor(["studio:read"]), "studio:read")).toBe(true);
  });

  it("does not let read satisfy write", () => {
    expect(hasScope(actor(["studio:read"]), "studio:write")).toBe(false);
  });

  it("grants everything with a bare wildcard", () => {
    expect(hasScope(actor(["*"]), "mcp:write")).toBe(true);
  });

  it("grants a prefix with a namespaced wildcard", () => {
    expect(hasScope(actor(["studio:*"]), "studio:write")).toBe(true);
    expect(hasScope(actor(["studio:*"]), "agents:read")).toBe(false);
  });

  it("treats an empty requirement as satisfied", () => {
    expect(hasScope(actor([]), "")).toBe(true);
  });

  it("reports every missing requirement in request order", () => {
    expect(missingScopes(actor(["agents:read"]), ["agents:read", "mcp:write", "a2a:invoke"])).toEqual([
      "mcp:write",
      "a2a:invoke"
    ]);
  });
});
