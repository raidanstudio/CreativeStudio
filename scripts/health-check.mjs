#!/usr/bin/env node
// A zero-cost deployment is healthy only when the live endpoint says so in the
// exact shape apps/api produces. A 200 is not enough: an Access login page can
// answer 200 with HTML, and a misconfigured Worker can answer 200 while
// reporting a paid policy. Both must fail.
import { pathToFileURL } from "node:url";

/**
 * @typedef {{
 *   url: string,
 *   timeoutMs?: number,
 *   attempts?: number,
 *   retryDelayMs?: number,
 *   headers?: Record<string, string>,
 *   fetchImpl?: typeof fetch
 * }} HealthOptions
 * @typedef {{ ok: boolean, status?: number, attempts: number, problems: string[] }} HealthResult
 */

/**
 * @param {HealthOptions} options
 * @returns {Promise<HealthResult>}
 */
export async function checkHealth({
  url,
  timeoutMs = 5000,
  attempts = 3,
  retryDelayMs = 500,
  headers = {},
  fetchImpl = fetch
}) {
  const total = Math.max(1, Math.trunc(attempts));
  let lastStatus;
  let lastProblems = [];

  for (let attempt = 1; attempt <= total; attempt += 1) {
    const result = await attemptOnce({ url, timeoutMs, headers, fetchImpl });
    lastStatus = result.status ?? lastStatus;
    lastProblems = result.problems;

    if (lastProblems.length === 0) {
      return { ok: true, status: result.status, attempts: attempt, problems: [] };
    }
    if (attempt < total) await delay(retryDelayMs);
  }

  return {
    ok: false,
    ...(lastStatus === undefined ? {} : { status: lastStatus }),
    attempts: total,
    problems: lastProblems
  };
}

/**
 * @param {{ url: string, timeoutMs: number, headers: Record<string, string>, fetchImpl: typeof fetch }} input
 * @returns {Promise<{ status?: number, problems: string[] }>}
 */
async function attemptOnce({ url, timeoutMs, headers, fetchImpl }) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { accept: "application/json", ...headers },
      // A redirect is never the origin answering for itself: an Access login
      // flow shows up here, and following it would turn a 302 into a 200 page.
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    return { problems: [`request failed: ${messageOf(error)}`] };
  }

  const status = response.status;
  const problems = [];

  if (status !== 200) {
    problems.push(`HTTP ${status}`);
    return { status, problems };
  }

  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/json")) {
    problems.push("content-type is not application/json");
  }

  let body;
  try {
    body = JSON.parse(await response.text());
  } catch {
    problems.push("body is not valid JSON");
    return { status, problems };
  }

  const record = body !== null && typeof body === "object" ? body : {};
  if (record.status !== "ok") problems.push("status field is not ok");
  if (record.billingPolicy !== "free_only") problems.push("billingPolicy is not free_only");
  if ((response.headers.get("cache-control") ?? "").toLowerCase() !== "no-store") {
    problems.push("cache-control is not no-store");
  }

  return { status, problems };
}

/**
 * @param {string[]} argv
 * @param {Record<string, string | undefined>} env
 * @returns {Promise<number>}
 */
export async function main(argv = process.argv.slice(2), env = process.env) {
  const url = readFlag(argv, "--url");
  if (!url) {
    console.error("usage: health-check.mjs --url <https://host/healthz> [--attempts N] [--timeout MS]");
    return 1;
  }

  const accessId = env.CF_ACCESS_CLIENT_ID;
  const accessSecret = env.CF_ACCESS_CLIENT_SECRET;
  /** @type {Record<string, string>} */
  const headers = accessId && accessSecret
    ? { "CF-Access-Client-Id": accessId, "CF-Access-Client-Secret": accessSecret }
    : {};

  const attempts = Number(readFlag(argv, "--attempts") ?? "3");
  const timeoutMs = Number(readFlag(argv, "--timeout") ?? "5000");

  const result = await checkHealth({
    url,
    attempts: Number.isFinite(attempts) && attempts > 0 ? attempts : 3,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000,
    headers
  });

  if (result.ok) {
    console.log(`healthy: HTTP ${result.status} with billingPolicy=free_only (${result.attempts} attempt(s))`);
    return 0;
  }

  console.error(`unhealthy after ${result.attempts} attempt(s): ${result.problems.join("; ")}`);
  return 1;
}

/** @param {number} ms */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** @param {unknown} error */
function messageOf(error) {
  if (error instanceof Error) {
    return error.name === "TimeoutError" || error.name === "AbortError"
      ? `timed out after ${error.message}`
      : error.message;
  }
  return String(error);
}

/**
 * @param {string[]} argv
 * @param {string} name
 * @returns {string | undefined}
 */
function readFlag(argv, name) {
  const index = argv.indexOf(name);
  if (index === -1) return undefined;
  const value = argv[index + 1];
  return value === undefined || value.startsWith("--") ? undefined : value;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  process.exit(await main());
}
