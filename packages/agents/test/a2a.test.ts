import { describe, expect, it } from "vitest";
import { MAX_A2A_INPUT_BYTES, validateA2AEnvelope } from "../src/a2a.ts";
import type { AgentDescriptor } from "../src/types.ts";

const target: AgentDescriptor = {
  id: "human-operator",
  name: "Human operator",
  kind: "human",
  status: "active",
  costModel: "free_only",
  capabilities: ["workflow.approve"]
};

const envelope = (overrides: Record<string, unknown> = {}) => ({
  taskId: "task-1",
  from: "api",
  to: "human-operator",
  capability: "workflow.approve",
  input: { projectId: "p-1" },
  ...overrides
});

describe("validateA2AEnvelope", () => {
  it("accepts a valid envelope and names the target", () => {
    const result = validateA2AEnvelope(envelope(), [target]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agent.id).toBe("human-operator");
      expect(result.taskId).toBe("task-1");
    }
  });

  it("rejects a non-object envelope", () => {
    expect(validateA2AEnvelope("task", [target])).toEqual({
      ok: false,
      reason: "INVALID_ENVELOPE"
    });
  });

  it("rejects an envelope missing a task id", () => {
    const { taskId, ...withoutTaskId } = envelope();
    void taskId;

    expect(validateA2AEnvelope(withoutTaskId, [target])).toEqual({
      ok: false,
      reason: "INVALID_ENVELOPE"
    });
  });

  it("rejects an unknown target", () => {
    expect(validateA2AEnvelope(envelope({ to: "ghost" }), [target])).toEqual({
      ok: false,
      reason: "UNKNOWN_AGENT"
    });
  });

  it("rejects a capability the target does not declare", () => {
    expect(validateA2AEnvelope(envelope({ capability: "video.render" }), [target])).toEqual({
      ok: false,
      reason: "CAPABILITY_NOT_DECLARED"
    });
  });

  it("refuses a paid target even when it declares the capability", () => {
    const paid: AgentDescriptor = { ...target, costModel: "paid" };

    expect(validateA2AEnvelope(envelope(), [paid])).toEqual({
      ok: false,
      reason: "PAID_PROVIDER_BLOCKED"
    });
  });

  it("refuses a disabled target", () => {
    const disabled: AgentDescriptor = { ...target, status: "disabled" };

    expect(validateA2AEnvelope(envelope(), [disabled])).toEqual({
      ok: false,
      reason: "ALL_AGENTS_UNAVAILABLE"
    });
  });

  it("rejects a payload above the cap", () => {
    const input = "x".repeat(MAX_A2A_INPUT_BYTES + 1);

    expect(validateA2AEnvelope(envelope({ input }), [target])).toEqual({
      ok: false,
      reason: "PAYLOAD_TOO_LARGE"
    });
  });
});
