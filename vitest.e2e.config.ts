import { defineConfig } from "vitest/config";

// The end-to-end suite starts real `wrangler dev` workers, so it is kept out of the
// unit gate (`npm run verify`) and runs as its own CI job: `npm run test:e2e`.
export default defineConfig({
  test: {
    include: ["scripts/test/worker-e2e.test.mjs"],
    environment: "node",
    testTimeout: 180_000,
    hookTimeout: 60_000,
    reporters: ["default"]
  }
});
