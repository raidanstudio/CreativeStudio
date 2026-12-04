export const AGENTS_VERSION = "0.1.0";

export { createRegistry } from "./registry.ts";
export { routeTask } from "./route.ts";
export { MAX_A2A_INPUT_BYTES, validateA2AEnvelope } from "./a2a.ts";
export type { RegistryResult } from "./registry.ts";
export type {
  A2AFailure,
  A2AResult,
  AgentDescriptor,
  AgentKind,
  AgentStatus,
  CostModel,
  RouteFailure,
  RouteResult
} from "./types.ts";
