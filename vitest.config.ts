import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/setup/global-db.ts"],
    // DB test files share one database; run files sequentially to keep TRUNCATE isolation simple.
    fileParallelism: false,
    hookTimeout: 120_000,
  },
});
