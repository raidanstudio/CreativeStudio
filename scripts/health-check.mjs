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
 *   expectedEnvironment?: string,
 *   fetchImpl?: typeof fetch
 * }} HealthOptions
 * @typedef {{ ok: boolean, status?: number, attempts: number, problems: string[] }} HealthResult
 */

/**
 * The service name apps/api reports. A payload from anything else is not this
 * deployment, however healthy it looks.
 */
export const EXPECTED_SERVICE = "raidanstudio-api";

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
  expectedEnvironment,
  fetchImpl = fetch
}) {
  // An Access service token is a bearer credential: never send it in clear text.
  if (hasAccessHeaders(headers) && !/^https:\/\//i.test(url)) {
    return {
      ok: false,
      attempts: 0,
      problems: ["refusing to send Access credentials over http; use https"]
    };
  }

  const total = Math.max(1, Math.trunc(attempts));
  let lastStatus;
  let lastProblems = [];

  for (let attempt = 1; attempt <= total; attempt += 1) {
    const result = await attemptOnce({
      url,
      timeoutMs,
      headers,
      expectedEnvironment,
      fetchImpl
    });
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
 * @param {Record<string, string>} headers
 * @returns {boolean}
 */
function hasAccessHeaders(headers) {
  return Object.keys(headers).some((name) => name.toLowerCase().startsWith("cf-access-"));
}

/**
 * @param {{ url: string, timeoutMs: number, headers: Record<string, string>, expectedEnvironment?: string, fetchImpl: typeof fetch }} input
 * @returns {Promise<{ status?: number, problems: string[] }>}
 */
async function attemptOnce({ url, timeoutMs, headers, expectedEnvironment, fetchImpl }) {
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
  } catch (error) {
    // An aborted body read is a timeout, not malformed JSON. Saying "not valid
    // JSON" here sends an operator looking for a payload bug that does not exist.
    problems.push(
      isAbort(error) ? `timed out after ${timeoutMs} ms while reading the body` : "body is not valid JSON"
    );
    return { status, problems };
  }

  const record = body !== null && typeof body === "object" ? body : {};
  if (record.status !== "ok") problems.push("status field is not ok");
  if (record.service !== EXPECTED_SERVICE) {
    problems.push(`service field is not ${EXPECTED_SERVICE}`);
  }
  if (record.billingPolicy !== "free_only") problems.push("billingPolicy is not free_only");
  if (expectedEnvironment !== undefined && record.environment !== expectedEnvironment) {
    problems.push(`environment is not ${expectedEnvironment}`);
  }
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
  const expectedEnvironment = readFlag(argv, "--expect-environment");

  const result = await checkHealth({
    url,
    attempts: Number.isFinite(attempts) && attempts > 0 ? attempts : 3,
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 5000,
    headers,
    ...(expectedEnvironment === undefined ? {} : { expectedEnvironment })
  });

  if (result.ok) {
    console.log(
      `healthy: HTTP ${result.status} with service=${EXPECTED_SERVICE}, ` +
        `billingPolicy=free_only${expectedEnvironment === undefined ? "" : `, environment=${expectedEnvironment}`} ` +
        `(${result.attempts} attempt(s))`
    );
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
function isAbort(error) {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

/**
 * Node reports transport failures as a TypeError("fetch failed") whose `cause`
 * carries the detail: a code, a message ("bad port"), or an AggregateError of
 * per-address attempts. Without it an operator cannot tell a wrong hostname from
 * a refused port.
 * @param {unknown} cause
 * @returns {string}
 */
function causeDetail(cause) {
  if (cause === null || typeof cause !== "object") return "";
  if ("code" in cause && typeof cause.code === "string" && cause.code !== "") return cause.code;
  if ("errors" in cause && Array.isArray(cause.errors)) {
    const codes = cause.errors
      .map((entry) =>
        entry !== null && typeof entry === "object" && "code" in entry ? String(entry.code ?? "") : ""
      )
      .filter((code) => code !== "");
    if (codes.length > 0) return [...new Set(codes)].join("/");
  }
  if ("message" in cause && typeof cause.message === "string") return cause.message;
  return "";
}

/** @param {unknown} error */
function messageOf(error) {
  if (error instanceof Error) {
    const base = isAbort(error) ? "timed out" : error.message;
    const detail = causeDetail(error.cause);
    return detail === "" || detail === base ? base : `${base} (${detail})`;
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
