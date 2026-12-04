import http from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { checkHealth } from "../health-check.mjs";

const servers = [];
const serve = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler);
    servers.push(server);
    server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}/healthz`));
  });

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((done) => server.close(done))));
});

const healthy = (_req, res) => {
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify({ status: "ok", billingPolicy: "free_only" }));
};

describe("checkHealth", () => {
  it("passes the real Worker payload", async () => {
    const url = await serve(healthy);
    expect(await checkHealth({ url, attempts: 1 })).toMatchObject({
      ok: true,
      status: 200,
      problems: []
    });
  });

  it("fails an HTML Access login page served with 200", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html>Sign in</html>");
    });
    const result = await checkHealth({ url, attempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.problems).toContain("content-type is not application/json");
  });

  it("fails a 200 payload reporting a paid policy", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ status: "ok", billingPolicy: "paid" }));
    });
    expect((await checkHealth({ url, attempts: 1 })).problems).toContain(
      "billingPolicy is not free_only"
    );
  });

  it("fails a 503 and reports the status", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(503, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ code: "BLOCKED_BY_ZERO_COST_POLICY" }));
    });
    const result = await checkHealth({ url, attempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.problems).toContain("HTTP 503");
  });

  it("retries a failing attempt and succeeds", async () => {
    let calls = 0;
    const url = await serve((req, res) => {
      calls += 1;
      if (calls === 1) {
        res.writeHead(500).end();
        return;
      }
      healthy(req, res);
    });
    const result = await checkHealth({ url, attempts: 2, retryDelayMs: 10 });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
  });

  it("fails instead of hanging when the endpoint never answers", async () => {
    const url = await serve(() => {});
    const result = await checkHealth({ url, attempts: 1, timeoutMs: 200 });
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain("request failed");
  });
});
