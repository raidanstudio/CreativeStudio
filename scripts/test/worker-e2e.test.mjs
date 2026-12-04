import { describe, expect, it } from "vitest";
import { verifyWorker } from "../verify-worker-e2e.mjs";

describe("worker runtime", () => {
  it(
    "serves health when free_only, refuses when paid, and rejects the wrong environment",
    async () => {
      expect(await verifyWorker()).toEqual({
        healthy: true,
        failClosed: true,
        identityEnforced: true
      });
    },
    180_000
  );
});
