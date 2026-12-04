/**
 * Replay protection for token ids.
 *
 * A stolen token that is replayed with the same `jti` is refused for as long as
 * the token could still be valid. The store is per process: it makes a replay
 * inside one isolate visible, and it is documented as a partial control — a
 * global guarantee needs shared storage, which this phase deliberately does not
 * add.
 */
export class InMemoryReplayGuard {
  private readonly seen = new Map<string, number>();
  private readonly maxEntries: number;

  constructor(options: { maxEntries?: number } = {}) {
    this.maxEntries = options.maxEntries ?? 10_000;
  }

  /**
   * Records a token id. Returns `false` when the id is already held by an
   * unexpired token, `true` when it is new (or its previous entry has expired).
   */
  claim(jti: string, expiresAtSec: number, nowMs: number): boolean {
    if (jti === "") return true;
    const nowSeconds = Math.floor(nowMs / 1000);
    this.prune(nowSeconds);

    const existing = this.seen.get(jti);
    if (existing !== undefined && existing > nowSeconds) return false;

    this.seen.set(jti, expiresAtSec);
    this.enforceCap();
    return true;
  }

  /** Entries currently held; exposed for tests and diagnostics. */
  get size(): number {
    return this.seen.size;
  }

  private prune(nowSeconds: number): void {
    for (const [jti, expiresAt] of this.seen) {
      if (expiresAt <= nowSeconds) this.seen.delete(jti);
    }
  }

  /** Drops the oldest inserted entry so a token flood cannot grow memory without bound. */
  private enforceCap(): void {
    while (this.seen.size > this.maxEntries) {
      const oldest = this.seen.keys().next();
      if (oldest.done === true) return;
      this.seen.delete(oldest.value);
    }
  }
}
