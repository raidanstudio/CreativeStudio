import { hasScope, type Actor } from "@raidan/auth";
import { isStage } from "@raidan/domain";
import type { AgentDescriptor } from "@raidan/agents";
import type { ProjectStore } from "./store.ts";

/** The MCP protocol revision this server speaks. */
export const MCP_PROTOCOL_VERSION = "2025-06-18";

export type McpAccess = "read" | "write";

export type McpTool = {
  name: string;
  description: string;
  /** Read tools need `mcp:read`; a write tool additionally needs `mcp:write`. */
  access: McpAccess;
  inputSchema: Record<string, unknown>;
};

/**
 * Every tool this server exposes. A write tool is listed as such so a client
 * can see the risk before calling it, and the scope gate is enforced per call,
 * not per session.
 */
export const MCP_TOOLS: readonly McpTool[] = Object.freeze([
  {
    name: "studio.agents.list",
    description: "List the agents this deployment can route to, with their declared capabilities.",
    access: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "studio.project.get",
    description: "Read one project by id for the caller's tenant.",
    access: "read",
    inputSchema: {
      type: "object",
      properties: { projectId: { type: "string" } },
      required: ["projectId"],
      additionalProperties: false
    }
  },
  {
    name: "studio.workflow.advance",
    description:
      "Move a project one stage forward. Refused when the domain's pipeline rules do not allow it.",
    access: "write",
    inputSchema: {
      type: "object",
      properties: {
        projectId: { type: "string" },
        stage: {
          type: "string",
          enum: ["writing", "visual_development", "production", "review", "final"]
        }
      },
      required: ["projectId", "stage"],
      additionalProperties: false
    }
  }
]);

export type JsonRpcId = string | number | null;

export type RpcError = {
  code: number;
  message: string;
  data?: Record<string, unknown>;
};

export type McpResponse = {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: RpcError;
};

export type McpContext = {
  actor: Actor;
  agents: readonly AgentDescriptor[];
  store: ProjectStore | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function error(id: JsonRpcId, code: number, message: string, data?: Record<string, unknown>): McpResponse {
  const response: McpResponse = { jsonrpc: "2.0", id, error: { code, message } };
  if (data !== undefined) response.error = { code, message, data };
  return response;
}

function text(value: unknown, isError = false): McpResponse["result"] {
  return {
    content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }],
    structuredContent: typeof value === "string" ? { value } : value,
    isError
  };
}

function readId(body: Record<string, unknown>): JsonRpcId | undefined {
  const id = body.id;
  if (id === undefined || id === null) return null;
  if (typeof id === "string" || typeof id === "number") return id;
  return undefined;
}

async function runTool(
  tool: McpTool,
  args: Record<string, unknown>,
  context: McpContext,
  id: JsonRpcId
): Promise<McpResponse> {
  if (tool.name === "studio.agents.list") {
    return { jsonrpc: "2.0", id, result: text({ agents: context.agents }) };
  }

  if (tool.name === "studio.project.get") {
    if (context.store === null) {
      return error(id, -32000, "STORE_NOT_CONFIGURED", { code: "STORE_NOT_CONFIGURED" });
    }
    if (context.actor.tenantId === null) {
      return error(id, -32001, "TENANT_REQUIRED", { code: "TENANT_REQUIRED" });
    }
    const projectId = args.projectId;
    if (typeof projectId !== "string" || projectId === "") {
      return error(id, -32602, "INVALID_PARAMS", { field: "projectId" });
    }
    const project = await context.store.get(context.actor.tenantId, projectId);
    if (project === null) {
      return { jsonrpc: "2.0", id, result: text("PROJECT_NOT_FOUND", true) };
    }
    return { jsonrpc: "2.0", id, result: text(project) };
  }

  if (tool.name === "studio.workflow.advance") {
    if (context.store === null) {
      return error(id, -32000, "STORE_NOT_CONFIGURED", { code: "STORE_NOT_CONFIGURED" });
    }
    if (context.actor.tenantId === null) {
      return error(id, -32001, "TENANT_REQUIRED", { code: "TENANT_REQUIRED" });
    }
    const projectId = args.projectId;
    if (typeof projectId !== "string" || projectId === "") {
      return error(id, -32602, "INVALID_PARAMS", { field: "projectId" });
    }
    if (!isStage(args.stage)) {
      return error(id, -32602, "INVALID_PARAMS", { field: "stage" });
    }
    const result = await context.store.advance(context.actor.tenantId, projectId, args.stage);
    if (!result.ok) {
      return { jsonrpc: "2.0", id, result: text(result.code, true) };
    }
    return { jsonrpc: "2.0", id, result: text({ ok: true, project: result.project }) };
  }

  return error(id, -32602, "UNKNOWN_TOOL", { tool: tool.name });
}

/**
 * Handles one JSON-RPC message.
 *
 * Batch arrays are refused rather than fanned out: a batch is an amplification
 * vector, and the API has no reason to execute ten tool calls under one
 * authorization check. Errors are JSON-RPC errors, never thrown exceptions, so
 * a malformed call cannot become a 500.
 */
export async function handleMcp(body: unknown, context: McpContext): Promise<McpResponse> {
  if (Array.isArray(body)) {
    return error(null, -32600, "INVALID_REQUEST", { reason: "BATCH_NOT_SUPPORTED" });
  }
  if (!isRecord(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return error(null, -32600, "INVALID_REQUEST");
  }

  const id = readId(body);
  if (id === undefined) return error(null, -32600, "INVALID_REQUEST", { field: "id" });

  const method = body.method;

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: { name: "raidanstudio-mcp", version: "0.1.0" },
        capabilities: { tools: {} }
      }
    };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: MCP_TOOLS.map((tool) => ({
          name: tool.name,
          description: tool.description,
          access: tool.access,
          inputSchema: tool.inputSchema,
          annotations: { readOnlyHint: tool.access === "read" }
        }))
      }
    };
  }

  if (method === "tools/call") {
    const params = body.params;
    if (!isRecord(params) || typeof params.name !== "string") {
      return error(id, -32602, "INVALID_PARAMS", { field: "name" });
    }

    const tool = MCP_TOOLS.find((entry) => entry.name === params.name);
    if (tool === undefined) return error(id, -32602, "UNKNOWN_TOOL", { tool: params.name });

    if (tool.access === "write" && !hasScope(context.actor, "mcp:write")) {
      return error(id, -32001, "SCOPE_REQUIRED", { code: "SCOPE_REQUIRED", scopes: ["mcp:write"] });
    }

    const args = isRecord(params.arguments) ? params.arguments : {};
    return runTool(tool, args, context, id);
  }

  return error(id, -32601, "METHOD_NOT_FOUND", { method });
}
