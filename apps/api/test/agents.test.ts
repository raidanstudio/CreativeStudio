import { describe, expect, it } from "vitest";
import { authEnv, bearer, mintToken, testApp, TEST_NOW } from "./token.ts";

const app = () => testApp({ now: () => TEST_NOW });

async function post(path: string, body: unknown, scope: string) {
  const token = await mintToken({ claims: { scope } });
  const response = await app().request(
    path,
    {
      method: "POST",
      headers: { ...bearer(token), "content-type": "application/json" },
      body: JSON.stringify(body)
    },
    authEnv()
  );
  return { response, body: (await response.json()) as Record<string, unknown> };
}

describe("agent routing", () => {
  it("routes a capability to the human operator", async () => {
    const { response, body } = await post(
      "/api/v1/agents/route",
      { capability: "workflow.approve" },
      "agents:route"
    );

    expect(response.status).toBe(200);
    expect(body.routed).toBe(true);
    expect((body.agent as Record<string, unknown>).id).toBe("human-operator");
  });

  it("reports a capability nobody declares", async () => {
    const { response, body } = await post(
      "/api/v1/agents/route",
      { capability: "poetry.write" },
      "agents:route"
    );

    expect(response.status).toBe(409);
    expect(body).toEqual({ code: "NO_CAPABLE_AGENT", reason: "NO_AGENT_FOR_CAPABILITY" });
  });

  it("refuses a capability only a disabled agent declares instead of pretending to route", async () => {
    const { response, body } = await post(
      "/api/v1/agents/route",
      { capability: "video.render" },
      "agents:route"
    );

    expect(response.status).toBe(409);
    expect(body).toEqual({ code: "NO_CAPABLE_AGENT", reason: "ALL_AGENTS_UNAVAILABLE" });
  });

  it("rejects a request without a capability", async () => {
    const { response } = await post("/api/v1/agents/route", {}, "agents:route");

    expect(response.status).toBe(400);
  });

  it("requires agents:route rather than agents:read", async () => {
    const { response } = await post(
      "/api/v1/agents/route",
      { capability: "workflow.approve" },
      "agents:read"
    );

    expect(response.status).toBe(403);
  });
});

describe("a2a acceptance", () => {
  const envelope = {
    taskId: "task-1",
    from: "api",
    to: "human-operator",
    capability: "workflow.approve",
    input: { projectId: "p-1" }
  };

  it("accepts a valid task and returns a correlation id", async () => {
    const { response, body } = await post("/a2a/tasks", envelope, "a2a:invoke");

    expect(response.status).toBe(202);
    expect(body.accepted).toBe(true);
    expect(body.taskId).toBe("task-1");
    expect(body.agentId).toBe("human-operator");
    expect(typeof body.correlationId).toBe("string");
  });

  it("rejects an unknown target", async () => {
    const { response, body } = await post(
      "/a2a/tasks",
      { ...envelope, to: "ghost" },
      "a2a:invoke"
    );

    expect(response.status).toBe(422);
    expect(body).toEqual({ code: "A2A_TASK_REJECTED", reason: "UNKNOWN_AGENT" });
  });

  it("rejects a capability the target does not declare", async () => {
    const { response, body } = await post(
      "/a2a/tasks",
      { ...envelope, capability: "video.render" },
      "a2a:invoke"
    );

    expect(response.status).toBe(422);
    expect(body).toEqual({ code: "A2A_TASK_REJECTED", reason: "CAPABILITY_NOT_DECLARED" });
  });

  it("refuses a target that is switched off", async () => {
    const { response, body } = await post(
      "/a2a/tasks",
      { ...envelope, to: "local-dcc-bridge", capability: "video.render" },
      "a2a:invoke"
    );

    expect(response.status).toBe(422);
    expect(body).toEqual({ code: "A2A_TASK_REJECTED", reason: "ALL_AGENTS_UNAVAILABLE" });
  });

  it("requires a2a:invoke", async () => {
    const { response } = await post("/a2a/tasks", envelope, "agents:read");

    expect(response.status).toBe(403);
  });
});
