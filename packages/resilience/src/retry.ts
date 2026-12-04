/**
 * Bounded retry for outbound calls.
 *
 * Three rules shape this module: a non-idempotent operation is attempted once,
 * a non-transient failure is not retried, and a retry loop always has a ceiling
 * (attempts and, optionally, wall-clock budget). The clock, sleep, and random
 * source are injectable so the tests never wait.
 */

export type RetryExhaustion = "attempts" | "budget" | "fatal";

export type RetryResult<T> =
  | { ok: true; value: T; attempts: number }
  | { ok: false; error: unknown; attempts: number; exhausted: RetryExhaustion };

export type RetryAttempt = {
  attempt: number;
  error: unknown;
  delayMs: number;
};

export type RetryOptions = {
  /** Total attempts, including the first. Defaults to 3. */
  attempts?: number;
  /** First backoff step. Defaults to 200 ms. */
  baseDelayMs?: number;
  /** Ceiling for any single delay. Defaults to 5000 ms. */
  maxDelayMs?: number;
  /** Wall-clock budget for the whole call. */
  budgetMs?: number;
  /** Set false for a POST that must not be repeated. Defaults to true. */
  idempotent?: boolean;
  isRetryable?: (error: unknown) => boolean;
  retryAfterMs?: (error: unknown) => number | null;
  now?: () => number;
  sleep?: (delayMs: number) => Promise<void>;
  random?: () => number;
  onAttempt?: (attempt: RetryAttempt) => void;
};

const RETRYABLE_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET"
]);

function statusOf(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null;
  const direct = (error as { status?: unknown }).status;
  if (typeof direct === "number") return direct;
  const response = (error as { response?: { status?: unknown } }).response;
  if (typeof response?.status === "number") return response.status;
  return null;
}

function codeOf(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

/**
 * Transient only: a server fault, a rate limit, or a dropped connection.
 * A 400 or a 401 is a caller problem and repeating it wastes the budget.
 */
export function isRetryableError(error: unknown): boolean {
  const status = statusOf(error);
  if (status !== null) return status === 429 || status >= 500;
  const code = codeOf(error);
  return code !== null && RETRYABLE_CODES.has(code);
}

/** Reads `Retry-After` as seconds or an HTTP date; `null` when unusable. */
export function parseRetryAfter(header: string | null, nowMs: number): number | null {
  if (header === null) return null;
  const value = header.trim();
  if (value === "") return null;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - nowMs);
}

export async function retry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {}
): Promise<RetryResult<T>> {
  const attempts = options.attempts ?? 3;
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new RangeError("retry: attempts must be an integer >= 1");
  }

  const baseDelayMs = options.baseDelayMs ?? 200;
  const maxDelayMs = options.maxDelayMs ?? 5000;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((delayMs: number) => new Promise<void>((resolve) => setTimeout(resolve, delayMs)));
  const random = options.random ?? Math.random;
  const idempotent = options.idempotent ?? true;
  const isRetryable = options.isRetryable ?? isRetryableError;
  const deadline = options.budgetMs === undefined ? null : now() + options.budgetMs;

  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const value = await operation(attempt);
      return { ok: true, value, attempts: attempt };
    } catch (error) {
      lastError = error;
      if (!idempotent) return { ok: false, error, attempts: attempt, exhausted: "fatal" };
      if (!isRetryable(error)) return { ok: false, error, attempts: attempt, exhausted: "fatal" };
      if (attempt === attempts) return { ok: false, error, attempts: attempt, exhausted: "attempts" };

      const computed = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(computed * 0.2 * Math.min(1, Math.max(0, random())));
      const hinted = options.retryAfterMs?.(error) ?? null;
      const delayMs = Math.min(maxDelayMs, hinted ?? computed + jitter);

      if (deadline !== null && now() + delayMs > deadline) {
        return { ok: false, error, attempts: attempt, exhausted: "budget" };
      }

      options.onAttempt?.({ attempt, error, delayMs });
      await sleep(delayMs);
    }
  }

  return { ok: false, error: lastError, attempts, exhausted: "attempts" };
}
