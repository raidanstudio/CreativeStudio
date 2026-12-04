import { describe, expect, it } from "vitest";
import { createAuditRecord, redact } from "../src/audit.ts";

describe("redact", () => {
  it("replaces credential-shaped keys at any depth", () => {
    const detail = {
      authorization: "Bearer abc",
      nested: { apiKey: "k", api_key: "k2", password: "p", token: "t", secret: "s" },
      keep: "value",
      list: [{ cookie: "c" }]
    };

    expect(redact(detail)).toEqual({
      authorization: "[redacted]",
      nested: {
        apiKey: "[redacted]",
        api_key: "[redacted]",
        password: "[redacted]",
        token: "[redacted]",
        secret: "[redacted]"
      },
      keep: "value",
      list: [{ cookie: "[redacted]" }]
    });
  });

  it("keeps ordinary detail intact", () => {
    expect(redact({ route: "/api/v1/agents", status: 200, nested: { ok: true } })).toEqual({
      route: "/api/v1/agents",
      status: 200,
      nested: { ok: true }
    });
  });

  it("marks a cycle instead of recursing forever", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;

    expect(redact({ cyclic })).toEqual({ cyclic: { self: "[unserializable]" } });
  });

  it("caps depth rather than walking an arbitrarily deep object", () => {
    const deep = { a: { b: { c: { d: { e: { f: { g: "too-deep" } } } } } } };

    const redacted = redact(deep);

    expect(JSON.stringify(redacted)).toContain("[unserializable]");
  });
});

describe("createAuditRecord", () => {
  it("stamps an ISO timestamp from the injected clock", () => {
    const record = createAuditRecord({
      actorId: "user-1",
      action: "api.request",
      outcome: "allowed",
      correlationId: "corr-1",
      now: Date.UTC(2026, 11, 4, 12, 0, 0)
    });

    expect(record.at).toBe("2026-12-04T12:00:00.000Z");
    expect(record.tenantId).toBeNull();
    expect(record.targetKind).toBeNull();
  });

  it("never emits a credential value", () => {
    const record = createAuditRecord({
      actorId: "user-1",
      action: "api.request",
      outcome: "denied",
      correlationId: "corr-1",
      detail: { authorization: "Bearer super-secret-value", route: "/mcp" }
    });

    expect(JSON.stringify(record)).not.toContain("super-secret-value");
    expect(record.detail.authorization).toBe("[redacted]");
  });

  it("rejects an empty action", () => {
    expect(() =>
      createAuditRecord({ actorId: null, action: "  ", outcome: "error", correlationId: "c" })
    ).toThrow(RangeError);
  });

  it("rejects an empty correlation id", () => {
    expect(() =>
      createAuditRecord({ actorId: null, action: "api.request", outcome: "error", correlationId: "" })
    ).toThrow(RangeError);
  });
});
