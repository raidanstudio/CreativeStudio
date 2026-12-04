/** Where an agent runs. `human` is a routable target: manual approval is a real step. */
export type AgentKind = "cloud" | "local" | "human";

/** `unhealthy` is distinct from `disabled`: one is broken, the other is switched off on purpose. */
export type AgentStatus = "active" | "disabled" | "unhealthy";

/** A paid agent may be registered so it is visible, but routing refuses it. */
export type CostModel = "free_only" | "paid";

export type AgentDescriptor = {
  id: string;
  name: string;
  kind: AgentKind;
  status: AgentStatus;
  costModel: CostModel;
  /** Exact capability strings this agent declares, for example `writing.draft`. */
  capabilities: readonly string[];
};

export type RouteFailure =
  | "NO_AGENT_FOR_CAPABILITY"
  | "ALL_AGENTS_UNAVAILABLE"
  | "PAID_PROVIDER_BLOCKED";

export type RouteResult =
  | { ok: true; agent: AgentDescriptor }
  | { ok: false; reason: RouteFailure };

export type A2AFailure = "INVALID_ENVELOPE" | "UNKNOWN_AGENT" | "CAPABILITY_NOT_DECLARED" | "PAYLOAD_TOO_LARGE";

export type A2AResult =
  | { ok: true; agent: AgentDescriptor; taskId: string }
  | { ok: false; reason: A2AFailure | RouteFailure };
