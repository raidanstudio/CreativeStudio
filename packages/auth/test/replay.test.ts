import { describe, expect, it } from "vitest";
import { InMemoryReplayGuard } from "../src/replay.ts";

const NOW = 1_800_000_000_000;
const NOW_SECONDS = Math.floor(NOW / 1000);

describe("InMemoryReplayGuard", () => {
  it("accepts a token id once", () => {
    const guard = new InMemoryReplayGuard();

    expect(guard.claim("jti-1", NOW_SECONDS + 60, NOW)).toBe(true);
  });

  it("refuses the same token id while it is still valid", () => {
    const guard = new InMemoryReplayGuard();
    guard.claim("jti-1", NOW_SECONDS + 60, NOW);

    expect(guard.claim("jti-1", NOW_SECONDS + 60, NOW + 1000)).toBe(false);
  });

  it("lets an expired id be claimed again", () => {
    const guard = new InMemoryReplayGuard();
    guard.claim("jti-1", NOW_SECONDS - 1, NOW);

    expect(guard.claim("jti-1", NOW_SECONDS + 60, NOW)).toBe(true);
  });

  it("treats an empty token id as non-replayable rather than colliding", () => {
    const guard = new InMemoryReplayGuard();

    expect(guard.claim("", NOW_SECONDS + 60, NOW)).toBe(true);
    expect(guard.claim("", NOW_SECONDS + 60, NOW)).toBe(true);
    expect(guard.size).toBe(0);
  });

  it("evicts the oldest entry past the cap instead of growing without bound", () => {
    const guard = new InMemoryReplayGuard({ maxEntries: 2 });
    guard.claim("jti-1", NOW_SECONDS + 60, NOW);
    guard.claim("jti-2", NOW_SECONDS + 60, NOW);
    guard.claim("jti-3", NOW_SECONDS + 60, NOW);

    expect(guard.size).toBe(2);
    expect(guard.claim("jti-2", NOW_SECONDS + 60, NOW)).toBe(false);
  });

  it("drops expired entries when it prunes", () => {
    const guard = new InMemoryReplayGuard();
    guard.claim("jti-1", NOW_SECONDS - 10, NOW);

    guard.claim("jti-2", NOW_SECONDS + 60, NOW);

    expect(guard.size).toBe(1);
  });
});
