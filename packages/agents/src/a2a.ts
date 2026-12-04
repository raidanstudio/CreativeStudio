import { routeTask } from "./route.ts";
import type { A2AResult, AgentDescriptor } from "./types.ts";

/** An A2A task may carry a payload, but not an arbitrary upload. */
export const MAX_A2A_INPUT_BYTES = 32 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Validates an agent-to-agent task envelope against the registry.
 *
 * Acceptance is a routing decision, not execution: the API returns the target
 * agent and a correlation id, and the actual handoff happens out of band. That
 * keeps this service request-driven with no polling loop.
 */
export function validateA2AEnvelope(
  envelope: unknown,
  agents: readonly AgentDescriptor[]
): A2AResult {
  if (!isRecord(envelope)) return { ok: false, reason: "INVALID_ENVELOPE" };

  const { taskId, from, to, capability, input } = envelope;
  if (!nonEmptyString(taskId) || !nonEmptyString(from) || !nonEmptyString(to)) {
    return { ok: false, reason: "INVALID_ENVELOPE" };
  }
  if (!nonEmptyString(capability)) return { ok: false, reason: "INVALID_ENVELOPE" };

  const size = new TextEncoder().encode(JSON.stringify(input ?? null)).byteLength;
  if (size > MAX_A2A_INPUT_BYTES) return { ok: false, reason: "PAYLOAD_TOO_LARGE" };

  const target = agents.find((agent) => agent.id === to);
  if (target === undefined) return { ok: false, reason: "UNKNOWN_AGENT" };
  if (!target.capabilities.includes(capability)) {
    return { ok: false, reason: "CAPABILITY_NOT_DECLARED" };
  }

  const routed = routeTask([target], { capability });
  if (!routed.ok) return { ok: false, reason: routed.reason };

  return { ok: true, agent: routed.agent, taskId };
}
