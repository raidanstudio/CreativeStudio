import type { AgentDescriptor, AgentKind, AgentStatus, CostModel } from "./types.ts";

const KINDS: readonly AgentKind[] = ["cloud", "local", "human"];
const STATUSES: readonly AgentStatus[] = ["active", "disabled", "unhealthy"];
const COST_MODELS: readonly CostModel[] = ["free_only", "paid"];

export type RegistryResult =
  | { ok: true; agents: readonly AgentDescriptor[] }
  | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates descriptors and returns them frozen.
 *
 * A bad entry is an error, never a silent drop: a registry that quietly omits
 * an agent looks healthy while routing fails for a reason nobody can see.
 */
export function createRegistry(input: unknown): RegistryResult {
  const raw = isRecord(input) && Array.isArray(input.agents) ? input.agents : input;
  if (!Array.isArray(raw)) return { ok: false, errors: ["registry: expected an array of agents"] };

  const errors: string[] = [];
  const agents: AgentDescriptor[] = [];
  const seen = new Set<string>();

  raw.forEach((entry, index) => {
    const at = `agents[${index}]`;
    if (!isRecord(entry)) {
      errors.push(`${at}: expected an object`);
      return;
    }

    const id = entry.id;
    if (typeof id !== "string" || id.trim() === "") {
      errors.push(`${at}.id: expected a non-empty string`);
      return;
    }
    if (seen.has(id)) {
      errors.push(`${at}.id: duplicate id ${id}`);
      return;
    }

    const name = entry.name;
    if (typeof name !== "string" || name.trim() === "") {
      errors.push(`${at}.name: expected a non-empty string`);
      return;
    }

    const kind = entry.kind;
    if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) {
      errors.push(`${at}.kind: expected one of ${KINDS.join(", ")}`);
      return;
    }

    const status = entry.status;
    if (typeof status !== "string" || !(STATUSES as readonly string[]).includes(status)) {
      errors.push(`${at}.status: expected one of ${STATUSES.join(", ")}`);
      return;
    }

    const costModel = entry.costModel;
    if (typeof costModel !== "string" || !(COST_MODELS as readonly string[]).includes(costModel)) {
      errors.push(`${at}.costModel: expected one of ${COST_MODELS.join(", ")}`);
      return;
    }

    const capabilities = entry.capabilities;
    if (!Array.isArray(capabilities) || capabilities.length === 0) {
      errors.push(`${at}.capabilities: expected at least one capability`);
      return;
    }
    const declared = new Set<string>();
    for (const capability of capabilities) {
      if (typeof capability !== "string" || capability.trim() === "") {
        errors.push(`${at}.capabilities: expected non-empty strings`);
        return;
      }
      if (declared.has(capability)) {
        errors.push(`${at}.capabilities: duplicate ${capability}`);
        return;
      }
      declared.add(capability);
    }

    seen.add(id);
    agents.push(
      Object.freeze({
        id,
        name,
        kind: kind as AgentKind,
        status: status as AgentStatus,
        costModel: costModel as CostModel,
        capabilities: Object.freeze([...declared])
      })
    );
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, agents: Object.freeze(agents) };
}
