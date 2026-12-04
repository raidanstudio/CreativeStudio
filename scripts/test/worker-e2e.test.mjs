import { describe, expect, it } from "vitest";
import { verifyWorker } from "../verify-worker-e2e.mjs";

describe("worker runtime", () => {
  it(
    "serves health when free_only and refuses when paid",
    async () => {
      expect(await verifyWorker()).toEqual({ healthy: true, failClosed: true });
    },
    180_000
  );
});
