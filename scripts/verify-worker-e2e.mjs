#!/usr/bin/env node
// Proves the guard on a real runtime, not in a mock: it starts `wrangler dev` twice
// on loopback, once with the declared zero-cost configuration and once with a paid
// policy forced in, and requires the first to serve health and the second to refuse.
import { spawn, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkHealth } from "./health-check.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER_BIN = path.join(REPO_ROOT, "node_modules", "wrangler", "bin", "wrangler.js");
const API_DIR = path.join(REPO_ROOT, "apps", "api");
const START_TIMEOUT_MS = 30_000;
const POLL_INTERVAL_MS = 250;

/**
 * A port nobody is listening on, so two runs can never collide.
 * @returns {Promise<number>}
 */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => (port > 0 ? resolve(port) : reject(new Error("no port assigned"))));
    });
  });
}

/**
 * Starts the Worker and resolves once the port answers anything at all. Wrangler's
 * output is captured so a failure to boot reports why instead of only a timeout.
 * @param {{ port: number, billingPolicy: string, deploymentEnv?: string, cwd?: string }} options
 * @returns {Promise<{ url: string, stop: () => Promise<void> }>}
 */
export async function runWorker({
  port,
  billingPolicy,
  deploymentEnv = "production",
  cwd = API_DIR
}) {
  if (!existsSync(WRANGLER_BIN)) {
    throw new Error(`wrangler is not installed at ${WRANGLER_BIN}; run npm ci first`);
  }

  const child = spawn(
    process.execPath,
    [
      WRANGLER_BIN,
      "dev",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--var",
      `BILLING_POLICY:${billingPolicy}`,
      "--var",
      `DEPLOYMENT_ENV:${deploymentEnv}`
    ],
    {
      cwd,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      detached: process.platform !== "win32"
    }
  );

  const output = createTail();
  child.stdout?.on("data", (chunk) => output.push(chunk));
  child.stderr?.on("data", (chunk) => output.push(chunk));

  const url = `http://127.0.0.1:${port}/healthz`;
  const stop = () => stopWorker(child);

  try {
    await waitForAnswer(url);
  } catch (error) {
    await stop();
    const tail = output.text();
    throw new Error(
      `${error instanceof Error ? error.message : String(error)}` +
        (tail === "" ? " (wrangler printed nothing)" : `\nwrangler output:\n${tail}`),
      { cause: error }
    );
  }

  return { url, stop };
}

/**
 * Keeps the last few kilobytes of child output: enough to see a startup error,
 * bounded so a chatty worker cannot grow memory.
 * @returns {{ push: (chunk: unknown) => void, text: () => string }}
 */
function createTail(limit = 4000) {
  let buffer = "";
  return {
    push(chunk) {
      buffer = `${buffer}${String(chunk)}`;
      if (buffer.length > limit) buffer = buffer.slice(-limit);
    },
    text() {
      return buffer.trim();
    }
  };
}

/**
 * Runs every half of the proof, always stopping the workers it started.
 * @returns {Promise<{ healthy: boolean, failClosed: boolean, identityEnforced: boolean }>}
 */
export async function verifyWorker() {
  const healthyResult = await probePolicy({
    billingPolicy: "free_only",
    deploymentEnv: "production"
  });
  const paidResult = await probePolicy({ billingPolicy: "paid", deploymentEnv: "production" });

  return {
    healthy: healthyResult.ok,
    failClosed: !paidResult.ok && paidResult.problems.includes("HTTP 503"),
    // Same worker, wrong expectation: a health check must not accept the wrong
    // deployment. Without this a green run could describe a host it never deployed.
    identityEnforced:
      !healthyResult.wrongIdentityOk &&
      healthyResult.wrongIdentityProblems.some((problem) => problem.startsWith("environment is not"))
  };
}

/**
 * @param {{ billingPolicy: string, deploymentEnv: string }} options
 * @returns {Promise<import("./health-check.mjs").HealthResult & {
 *   wrongIdentityOk: boolean,
 *   wrongIdentityProblems: string[]
 * }>}
 */
async function probePolicy({ billingPolicy, deploymentEnv }) {
  const worker = await runWorker({
    port: await freePort(),
    billingPolicy,
    deploymentEnv
  });
  try {
    const result = await checkHealth({
      url: worker.url,
      attempts: 10,
      timeoutMs: 2000,
      retryDelayMs: POLL_INTERVAL_MS,
      expectedEnvironment: deploymentEnv
    });
    const wrong = await checkHealth({
      url: worker.url,
      attempts: 1,
      timeoutMs: 2000,
      expectedEnvironment: `${deploymentEnv}-not-this-one`
    });
    return { ...result, wrongIdentityOk: wrong.ok, wrongIdentityProblems: wrong.problems };
  } finally {
    await worker.stop();
  }
}

/**
 * @param {string} url
 * @returns {Promise<void>}
 */
async function waitForAnswer(url) {
  const deadline = Date.now() + START_TIMEOUT_MS;

  while (Date.now() < deadline) {
    try {
      await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(2000) });
      return;
    } catch {
      await delay(POLL_INTERVAL_MS);
    }
  }

  throw new Error(`worker did not answer on ${url} within ${START_TIMEOUT_MS} ms`);
}

/**
 * Kills the whole tree: `wrangler dev` owns a `workerd` child that outlives a
 * plain SIGKILL of the parent on Windows.
 * @param {import("node:child_process").ChildProcess} child
 * @returns {Promise<void>}
 */
async function stopWorker(child) {
  const pid = child.pid;
  if (pid === undefined) return;

  const exited = new Promise((resolve) => child.once("exit", resolve));

  // Always attempt the tree kill when a pid is known, even if wrangler's own
  // process already exited: `workerd` is a child and would otherwise survive.
  await new Promise((resolve) => {
    if (process.platform === "win32") {
      execFile("taskkill", ["/F", "/T", "/PID", String(pid)], { timeout: 5000 }, () =>
        resolve(undefined)
      );
      return;
    }
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
    resolve(undefined);
  });

  await Promise.race([exited, delay(5000)]);
}

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function main() {
  try {
    const result = await verifyWorker();
    if (result.healthy && result.failClosed && result.identityEnforced) {
      console.log(
        "worker e2e: free_only serves health; paid policy refused with 503; " +
          "a wrong expected environment is rejected"
      );
      return 0;
    }
    console.error(`worker e2e failed: ${JSON.stringify(result)}`);
    return 1;
  } catch (error) {
    console.error(`worker e2e failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  process.exit(await main());
}
