import { describe, expect, it } from "vitest";
import { canTransition, type Project } from "@raidan/domain";
import { createApp } from "../src/app.ts";
import type { ProjectStore } from "../src/store.ts";
import { authEnv, bearer, mintToken, testApp, TEST_NOW } from "./token.ts";

const TENANT = "tenant-1";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p-1",
    tenantId: TENANT,
    title: "Test project",
    logline: null,
    stage: "writing",
    writingApprovedAt: null,
    visualsApprovedAt: null,
    revision: 1,
    createdAt: "2026-12-04T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    ...overrides
  };
}

/** A store that applies the real domain rules, so a refusal here is the domain's answer. */
function createStore(initial: Project[]): ProjectStore {
  const projects = new Map(initial.map((project) => [`${project.tenantId}:${project.id}`, project]));

  return {
    async get(tenantId, projectId) {
      return projects.get(`${tenantId}:${projectId}`) ?? null;
    },
    async advance(tenantId, projectId, stage) {
      const key = `${tenantId}:${projectId}`;
      const current = projects.get(key);
      if (current === undefined) return { ok: false, code: "PROJECT_NOT_FOUND" };

      const transition = canTransition(current.stage, stage, {
        writing: current.writingApprovedAt !== null,
        visuals: current.visualsApprovedAt !== null
      });
      if (!transition.allowed) return { ok: false, code: transition.code };

      const updated: Project = { ...current, stage, revision: current.revision + 1 };
      projects.set(key, updated);
      return { ok: true, project: updated };
    }
  };
}

const token = (scope = "mcp:read mcp:write") =>
  mintToken({ claims: { scope, tenant_id: TENANT } });

type RpcBody = Record<string, unknown>;

async function rpc(app: ReturnType<typeof createApp>, body: RpcBody, scope?: string) {
  const auth = await token(scope);
  const response = await app.request(
    "/mcp",
    {
      method: "POST",
      headers: { ...bearer(auth), "content-type": "application/json" },
      body: JSON.stringify(body)
    },
    authEnv()
  );
  return { response, body: (await response.json()) as Record<string, unknown> };
}

const call = (name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name, arguments: args }
});

describe("mcp", () => {
  it("initializes with a protocol version and server identity", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const { response, body } = await rpc(app, { jsonrpc: "2.0", id: 1, method: "initialize" });

    expect(response.status).toBe(200);
    const result = body.result as Record<string, unknown>;
    expect(result.protocolVersion).toBe("2025-06-18");
    expect(result.serverInfo).toEqual({ name: "raidanstudio-mcp", version: "0.1.0" });
  });

  it("lists the write tool as a write tool", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const { body } = await rpc(app, { jsonrpc: "2.0", id: 1, method: "tools/list" });

    const tools = (body.result as { tools: Array<Record<string, unknown>> }).tools;
    const advance = tools.find((tool) => tool.name === "studio.workflow.advance");
    const read = tools.find((tool) => tool.name === "studio.agents.list");
    expect(advance?.access).toBe("write");
    expect(advance?.annotations).toEqual({ readOnlyHint: false });
    expect(read?.access).toBe("read");
    expect(read?.annotations).toEqual({ readOnlyHint: true });
  });

  it("refuses a write tool without mcp:write", async () => {
    const app = testApp({ now: () => TEST_NOW, store: createStore([makeProject()]) });

    const { response, body } = await rpc(
      app,
      call("studio.workflow.advance", { projectId: "p-1", stage: "visual_development" }),
      "mcp:read"
    );

    expect(response.status).toBe(200);
    const error = body.error as Record<string, unknown>;
    expect(error.message).toBe("SCOPE_REQUIRED");
    expect(error.data).toEqual({ code: "SCOPE_REQUIRED", scopes: ["mcp:write"] });
  });

  it("serves a read tool without mcp:write", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const { body } = await rpc(app, call("studio.agents.list"), "mcp:read");

    const result = body.result as { isError: boolean; structuredContent: { agents: unknown[] } };
    expect(result.isError).toBe(false);
    expect(result.structuredContent.agents.length).toBeGreaterThan(0);
  });

  it("rejects an unknown tool with -32602", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const { body } = await rpc(app, call("studio.unknown"));

    expect((body.error as Record<string, unknown>).code).toBe(-32602);
  });

  it("rejects a batch array instead of fanning it out", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const { body } = await rpc(app, [
      { jsonrpc: "2.0", id: 1, method: "initialize" }
    ] as unknown as RpcBody);

    expect((body.error as Record<string, unknown>).code).toBe(-32600);
    expect((body.error as Record<string, unknown>).data).toEqual({
      reason: "BATCH_NOT_SUPPORTED"
    });
  });

  it("answers STORE_NOT_CONFIGURED when no store is wired", async () => {
    const app = testApp({ now: () => TEST_NOW });

    const { body } = await rpc(
      app,
      call("studio.workflow.advance", { projectId: "p-1", stage: "visual_development" })
    );

    expect((body.error as Record<string, unknown>).message).toBe("STORE_NOT_CONFIGURED");
  });

  it("returns the domain code when the transition is refused", async () => {
    const app = testApp({ now: () => TEST_NOW, store: createStore([makeProject()]) });

    const { body } = await rpc(
      app,
      call("studio.workflow.advance", { projectId: "p-1", stage: "production" })
    );

    const result = body.result as { isError: boolean; content: Array<{ text: string }> };
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe("TRANSITION_NOT_ALLOWED");
  });

  it("advances a project the domain allows", async () => {
    const app = testApp({ now: () => TEST_NOW, store: createStore([makeProject()]) });

    const { body } = await rpc(
      app,
      call("studio.workflow.advance", { projectId: "p-1", stage: "visual_development" })
    );

    const result = body.result as { isError: boolean; structuredContent: { project: Project } };
    expect(result.isError).toBe(false);
    expect(result.structuredContent.project.stage).toBe("visual_development");
    expect(result.structuredContent.project.revision).toBe(2);
  });

  it("reports a missing project rather than inventing one", async () => {
    const app = testApp({ now: () => TEST_NOW, store: createStore([makeProject()]) });

    const { body } = await rpc(app, call("studio.project.get", { projectId: "p-9" }));

    const result = body.result as { isError: boolean; content: Array<{ text: string }> };
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe("PROJECT_NOT_FOUND");
  });
});
