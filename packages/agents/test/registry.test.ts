import { describe, expect, it } from "vitest";
import { createRegistry } from "../src/registry.ts";

const valid = {
  id: "human-operator",
  name: "Human operator",
  kind: "human",
  status: "active",
  costModel: "free_only",
  capabilities: ["workflow.approve"]
};

describe("createRegistry", () => {
  it("accepts a well-formed descriptor", () => {
    const result = createRegistry([valid]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agents).toHaveLength(1);
      expect(result.agents[0]?.capabilities).toEqual(["workflow.approve"]);
    }
  });

  it("accepts the wrapped shape", () => {
    const result = createRegistry({ agents: [valid] });

    expect(result.ok).toBe(true);
  });

  it("returns frozen agents so a caller cannot mutate the registry", () => {
    const result = createRegistry([valid]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      const agent = result.agents[0];
      expect(Object.isFrozen(agent)).toBe(true);
      expect(Object.isFrozen(agent?.capabilities)).toBe(true);
    }
  });

  it("rejects a duplicate id", () => {
    const result = createRegistry([valid, { ...valid, name: "Duplicate" }]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("duplicate id human-operator");
  });

  it("rejects an empty capability list", () => {
    const result = createRegistry([{ ...valid, capabilities: [] }]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("at least one capability");
  });

  it("rejects an unknown cost model", () => {
    const result = createRegistry([{ ...valid, costModel: "cheap" }]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("costModel");
  });

  it("rejects an unknown status", () => {
    const result = createRegistry([{ ...valid, status: "sleeping" }]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(" ")).toContain("status");
  });

  it("rejects a non-array registry instead of reading it as empty", () => {
    const result = createRegistry({ agents: "human-operator" });

    expect(result.ok).toBe(false);
  });

  it("reports every bad entry rather than the first", () => {
    const result = createRegistry([
      { ...valid, id: "" },
      { ...valid, id: "second", kind: "robot" }
    ]);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toHaveLength(2);
  });
});
