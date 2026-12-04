/**
 * A fixed-window limiter, per process.
 *
 * Fixed windows are chosen over a token bucket because the arithmetic is
 * auditable and the reset instant is honest to the caller (`Retry-After`).
 * The store is bounded: a request flood with unique keys evicts the oldest
 * entry instead of growing memory without limit.
 */

export type RateLimitOptions = {
  /** Requests allowed per key per window. */
  limit: number;
  windowMs: number;
  /** Distinct keys retained. Defaults to 10 000. */
  maxKeys?: number;
};

export type RateLimitDecision = {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Epoch milliseconds at which the current window ends. */
  resetAt: number;
  retryAfterSeconds: number;
};

type Window = { count: number; resetAt: number };

export class FixedWindowLimiter {
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly windows = new Map<string, Window>();

  constructor(options: RateLimitOptions) {
    if (!Number.isInteger(options.limit) || options.limit < 1) {
      throw new RangeError("FixedWindowLimiter: limit must be an integer >= 1");
    }
    if (!Number.isFinite(options.windowMs) || options.windowMs < 1) {
      throw new RangeError("FixedWindowLimiter: windowMs must be a positive number");
    }
    this.limit = options.limit;
    this.windowMs = options.windowMs;
    this.maxKeys = options.maxKeys ?? 10_000;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitDecision {
    const windowStart = Math.floor(nowMs / this.windowMs) * this.windowMs;
    const resetAt = windowStart + this.windowMs;

    let entry = this.windows.get(key);
    if (entry === undefined || entry.resetAt !== resetAt) {
      entry = { count: 0, resetAt };
      this.windows.set(key, entry);
      this.enforceCap();
    }

    const allowed = entry.count < this.limit;
    if (allowed) entry.count += 1;

    return {
      allowed,
      limit: this.limit,
      remaining: Math.max(0, this.limit - entry.count),
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - nowMs) / 1000))
    };
  }

  /** Keys currently tracked; exposed for tests and diagnostics. */
  get size(): number {
    return this.windows.size;
  }

  private enforceCap(): void {
    while (this.windows.size > this.maxKeys) {
      const oldest = this.windows.keys().next();
      if (oldest.done === true) return;
      this.windows.delete(oldest.value);
    }
  }
}
