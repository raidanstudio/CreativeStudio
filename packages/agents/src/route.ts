import type { AgentDescriptor, RouteResult } from "./types.ts";

/**
 * Picks the agent that should receive a task.
 *
 * Precedence is explicit: an agent must declare the capability, it must not be
 * paid, and it must be active. The winner is the lowest `id`, not the first in
 * the array, so the same registry routes the same way regardless of how it was
 * assembled. A paid-only match is reported as such instead of as "unavailable",
 * because the operator's fix is different.
 */
export function routeTask(
  agents: readonly AgentDescriptor[],
  request: { capability: string }
): RouteResult {
  const capable = agents.filter((agent) => agent.capabilities.includes(request.capability));
  if (capable.length === 0) return { ok: false, reason: "NO_AGENT_FOR_CAPABILITY" };

  const free = capable.filter((agent) => agent.costModel === "free_only");
  if (free.length === 0) return { ok: false, reason: "PAID_PROVIDER_BLOCKED" };

  const available = free.filter((agent) => agent.status === "active");
  if (available.length === 0) return { ok: false, reason: "ALL_AGENTS_UNAVAILABLE" };

  const [first, ...rest] = available;
  if (first === undefined) return { ok: false, reason: "ALL_AGENTS_UNAVAILABLE" };
  const winner = rest.reduce((best, agent) => (agent.id < best.id ? agent : best), first);
  return { ok: true, agent: winner };
}
