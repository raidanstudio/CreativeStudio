import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/**/test/**/*.test.ts",
      "apps/**/test/**/*.test.ts",
      "scripts/**/test/**/*.test.mjs"
    ],
    // Starts a real wrangler runtime; it has its own config and CI job
    // (vitest.e2e.config.ts, npm run test:e2e) so the unit gate stays hermetic.
    exclude: [...configDefaults.exclude, "scripts/test/worker-e2e.test.mjs"],
    environment: "node",
    reporters: ["default"]
  }
});
