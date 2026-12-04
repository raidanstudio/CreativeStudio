import { describe, expect, it } from "vitest";
import { routeTask } from "../src/route.ts";
import type { AgentDescriptor } from "../src/types.ts";

const agent = (overrides: Partial<AgentDescriptor> = {}): AgentDescriptor => ({
  id: "agent-a",
  name: "Agent A",
  kind: "cloud",
  status: "active",
  costModel: "free_only",
  capabilities: ["writing.draft"],
  ...overrides
});

describe("routeTask", () => {
  it("routes to the free agent when a paid one also matches", () => {
    const result = routeTask(
      [
        agent({ id: "paid-writer", costModel: "paid" }),
        agent({ id: "free-writer", costModel: "free_only" })
      ],
      { capability: "writing.draft" }
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.agent.id).toBe("free-writer");
  });

  it("refuses when the only capable agent is paid", () => {
    const result = routeTask([agent({ costModel: "paid" })], { capability: "writing.draft" });

    expect(result).toEqual({ ok: false, reason: "PAID_PROVIDER_BLOCKED" });
  });

  it("refuses a disabled agent", () => {
    const result = routeTask([agent({ status: "disabled" })], { capability: "writing.draft" });

    expect(result).toEqual({ ok: false, reason: "ALL_AGENTS_UNAVAILABLE" });
  });

  it("refuses an unhealthy agent", () => {
    const result = routeTask([agent({ status: "unhealthy" })], { capability: "writing.draft" });

    expect(result).toEqual({ ok: false, reason: "ALL_AGENTS_UNAVAILABLE" });
  });

  it("refuses a capability nobody declares", () => {
    const result = routeTask([agent()], { capability: "video.render" });

    expect(result).toEqual({ ok: false, reason: "NO_AGENT_FOR_CAPABILITY" });
  });

  it("is deterministic when two agents tie, choosing the lowest id", () => {
    const result = routeTask(
      [
        agent({ id: "writer-b", name: "B" }),
        agent({ id: "writer-a", name: "A" })
      ],
      { capability: "writing.draft" }
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.agent.id).toBe("writer-a");
  });

  it("prefers an available free agent over a disabled free one", () => {
    const result = routeTask(
      [
        agent({ id: "a-disabled", status: "disabled" }),
        agent({ id: "b-active", status: "active" })
      ],
      { capability: "writing.draft" }
    );

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.agent.id).toBe("b-active");
  });

  it("does not route on a capability the agent merely shares a prefix with", () => {
    const result = routeTask([agent({ capabilities: ["writing.draft"] })], {
      capability: "writing"
    });

    expect(result).toEqual({ ok: false, reason: "NO_AGENT_FOR_CAPABILITY" });
  });
});
