import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["tests/global-setup.ts"],
    fileParallelism: false, // integration tests share one test database
    testTimeout: 20000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://playconnect@localhost:5433/playconnect_test",
      JWT_SECRET: "test-secret",
      ANTHROPIC_API_KEY: "",
    },
  },
});
