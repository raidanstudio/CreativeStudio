import http from "node:http";
import net from "node:net";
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

const healthyBody = {
  status: "ok",
  service: "raidanstudio-api",
  billingPolicy: "free_only",
  environment: "production"
};

const healthy = (_req, res) => {
  res.writeHead(200, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(healthyBody));
};

describe("checkHealth", () => {
  it("passes the real Worker payload", async () => {
    const url = await serve(healthy);
    expect(
      await checkHealth({ url, attempts: 1, expectedEnvironment: "production" })
    ).toMatchObject({ ok: true, status: 200, problems: [] });
  });

  it("fails a 200 JSON payload from a different service", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ ...healthyBody, service: "some-other-app" }));
    });
    const result = await checkHealth({ url, attempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.problems).toContain("service field is not raidanstudio-api");
  });

  it("fails when the endpoint is a different deployment than the one expected", async () => {
    const url = await serve(healthy);
    const result = await checkHealth({ url, attempts: 1, expectedEnvironment: "development" });
    expect(result.ok).toBe(false);
    expect(result.problems).toContain("environment is not development");
  });

  it("refuses to send Access credentials over plaintext http", async () => {
    let reached = 0;
    const url = await serve((req, res) => {
      reached += 1;
      healthy(req, res);
    });
    const result = await checkHealth({
      url,
      attempts: 1,
      headers: { "CF-Access-Client-Id": "id", "CF-Access-Client-Secret": "secret" }
    });
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain("refusing to send Access credentials over http");
    expect(reached).toBe(0);
  });

  it("names the connection failure instead of only 'fetch failed'", async () => {
    // A closed loopback port on a normal range: undici's cause carries
    // ECONNREFUSED and a bare "fetch failed" would hide it.
    const port = await new Promise((resolve) => {
      const probe = net.createServer();
      probe.listen(0, "127.0.0.1", () => {
        const { port: assigned } = probe.address();
        probe.close(() => resolve(assigned));
      });
    });
    const result = await checkHealth({ url: `http://127.0.0.1:${port}/healthz`, attempts: 1 });
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain("ECONNREFUSED");
  });

  it("fails instead of hanging while reading the body", async () => {
    const url = await serve((_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.write('{"status":"ok"');
    });
    const result = await checkHealth({ url, attempts: 1, timeoutMs: 200 });
    expect(result.ok).toBe(false);
    expect(result.problems.join(" ")).toContain("timed out");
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
