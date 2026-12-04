import { describe, expect, it } from "vitest";
import { isRetryableError, parseRetryAfter, retry } from "../src/retry.ts";

const httpError = (status: number): Error & { status: number } =>
  Object.assign(new Error(`http ${status}`), { status });

function clock(start = 0) {
  let current = start;
  return {
    now: () => current,
    sleep: async (delayMs: number) => {
      current += delayMs;
    }
  };
}

describe("retry", () => {
  it("does not retry a non-idempotent operation", async () => {
    const time = clock();
    let calls = 0;

    const result = await retry(
      async () => {
        calls += 1;
        throw httpError(503);
      },
      { idempotent: false, now: time.now, sleep: time.sleep }
    );

    expect(calls).toBe(1);
    expect(result).toMatchObject({ ok: false, attempts: 1, exhausted: "fatal" });
  });

  it("retries a 503 and succeeds on the second attempt", async () => {
    const time = clock();
    let calls = 0;

    const result = await retry(
      async () => {
        calls += 1;
        if (calls === 1) throw httpError(503);
        return "done";
      },
      { now: time.now, sleep: time.sleep, random: () => 0 }
    );

    expect(result).toEqual({ ok: true, value: "done", attempts: 2 });
  });

  it("does not retry a 400", async () => {
    const time = clock();
    let calls = 0;

    const result = await retry(
      async () => {
        calls += 1;
        throw httpError(400);
      },
      { now: time.now, sleep: time.sleep }
    );

    expect(calls).toBe(1);
    expect(result).toMatchObject({ ok: false, exhausted: "fatal" });
  });

  it("honours a Retry-After hint over the computed backoff", async () => {
    const time = clock();
    const delays: number[] = [];

    await retry(
      async () => {
        throw httpError(429);
      },
      {
        attempts: 2,
        baseDelayMs: 10,
        now: time.now,
        sleep: time.sleep,
        retryAfterMs: () => 2000,
        onAttempt: ({ delayMs }) => delays.push(delayMs)
      }
    );

    expect(delays).toEqual([2000]);
  });

  it("caps a single delay at maxDelayMs", async () => {
    const time = clock();
    const delays: number[] = [];

    await retry(
      async () => {
        throw httpError(500);
      },
      {
        attempts: 2,
        baseDelayMs: 60_000,
        maxDelayMs: 1000,
        now: time.now,
        sleep: time.sleep,
        onAttempt: ({ delayMs }) => delays.push(delayMs)
      }
    );

    expect(delays).toEqual([1000]);
  });

  it("stops before the budget would be exceeded", async () => {
    const time = clock();
    let calls = 0;

    const result = await retry(
      async () => {
        calls += 1;
        throw httpError(503);
      },
      { attempts: 5, baseDelayMs: 200, budgetMs: 100, now: time.now, sleep: time.sleep }
    );

    expect(calls).toBe(1);
    expect(result).toMatchObject({ ok: false, attempts: 1, exhausted: "budget" });
  });

  it("reports how many attempts were made before giving up", async () => {
    const time = clock();

    const result = await retry(
      async () => {
        throw httpError(503);
      },
      { attempts: 3, baseDelayMs: 1, maxDelayMs: 1, now: time.now, sleep: time.sleep }
    );

    expect(result).toMatchObject({ ok: false, attempts: 3, exhausted: "attempts" });
  });

  it("rejects an attempt count below one", async () => {
    await expect(retry(async () => "x", { attempts: 0 })).rejects.toThrow(RangeError);
  });

  it("retries a dropped connection", async () => {
    const time = clock();
    let calls = 0;

    const result = await retry(
      async () => {
        calls += 1;
        if (calls === 1) throw Object.assign(new Error("reset"), { code: "ECONNRESET" });
        return 1;
      },
      { now: time.now, sleep: time.sleep }
    );

    expect(result.ok).toBe(true);
  });
});

describe("isRetryableError", () => {
  it("retries 5xx and 429 only among HTTP statuses", () => {
    expect(isRetryableError(httpError(500))).toBe(true);
    expect(isRetryableError(httpError(429))).toBe(true);
    expect(isRetryableError(httpError(401))).toBe(false);
    expect(isRetryableError(httpError(404))).toBe(false);
  });

  it("reads a nested response status", () => {
    expect(isRetryableError({ response: { status: 502 } })).toBe(true);
  });

  it("does not treat an arbitrary error as transient", () => {
    expect(isRetryableError(new Error("boom"))).toBe(false);
  });
});

describe("parseRetryAfter", () => {
  const now = Date.parse("2026-12-04T00:00:00Z");

  it("reads seconds", () => {
    expect(parseRetryAfter("3", now)).toBe(3000);
  });

  it("reads an HTTP date", () => {
    expect(parseRetryAfter("Thu, 04 Dec 2026 00:00:10 GMT", now)).toBe(10_000);
  });

  it("never returns a negative delay", () => {
    expect(parseRetryAfter("Thu, 04 Dec 2026 00:00:00 GMT", now + 5000)).toBe(0);
  });

  it("returns null for an unusable header", () => {
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(parseRetryAfter("soon", now)).toBeNull();
  });
});
