import { describe, expect, it } from "vitest";
import { FixedWindowLimiter } from "../src/rate-limit.ts";

describe("FixedWindowLimiter", () => {
  it("allows up to the limit then refuses", () => {
    const limiter = new FixedWindowLimiter({ limit: 2, windowMs: 1000 });

    expect(limiter.check("actor", 0).allowed).toBe(true);
    expect(limiter.check("actor", 0).allowed).toBe(true);
    const refused = limiter.check("actor", 0);

    expect(refused.allowed).toBe(false);
    expect(refused.remaining).toBe(0);
    expect(refused.limit).toBe(2);
  });

  it("reports the seconds until the window resets", () => {
    const limiter = new FixedWindowLimiter({ limit: 1, windowMs: 60_000 });
    limiter.check("actor", 0);

    expect(limiter.check("actor", 30_000).retryAfterSeconds).toBe(30);
  });

  it("starts a fresh window after the window ends", () => {
    const limiter = new FixedWindowLimiter({ limit: 1, windowMs: 1000 });
    limiter.check("actor", 0);

    expect(limiter.check("actor", 999).allowed).toBe(false);
    expect(limiter.check("actor", 1000).allowed).toBe(true);
  });

  it("keeps keys independent", () => {
    const limiter = new FixedWindowLimiter({ limit: 1, windowMs: 1000 });
    limiter.check("one", 0);

    expect(limiter.check("two", 0).allowed).toBe(true);
  });

  it("evicts the oldest key past the cap", () => {
    const limiter = new FixedWindowLimiter({ limit: 5, windowMs: 1000, maxKeys: 2 });
    limiter.check("a", 0);
    limiter.check("b", 0);
    limiter.check("c", 0);

    expect(limiter.size).toBe(2);
  });

  it("keeps refusing until the window resets", () => {
    const limiter = new FixedWindowLimiter({ limit: 1, windowMs: 1000 });
    limiter.check("actor", 0);

    expect(limiter.check("actor", 500).allowed).toBe(false);
    expect(limiter.check("actor", 500).remaining).toBe(0);
    expect(limiter.check("actor", 1000).allowed).toBe(true);
  });

  it("rejects an invalid limit", () => {
    expect(() => new FixedWindowLimiter({ limit: 0, windowMs: 1000 })).toThrow(RangeError);
  });
});
