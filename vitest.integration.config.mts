import "dotenv/config";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { operatorTestEnv } from "./tests/setup/operator-env";

const databaseUrl = process.env.TEST_DATABASE_URL;

// These tests write to the database, so they must never reach the development data.
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_test")) {
  throw new Error("TEST_DATABASE_URL must point at a database whose name ends with _test");
}

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    setupFiles: ["./tests/setup/no-real-operators.ts", "./tests/setup/bank-account.ts"],
    // dotenv above reads the local .env for TEST_DATABASE_URL; operatorTestEnv then overrides
    // every operator setting it may hold.
    env: {
      ...operatorTestEnv,
      DATABASE_URL: databaseUrl,
      STORAGE_DRIVER: "local",
      UPLOADS_DIR: path.join(os.tmpdir(), "3dp-shop-integration-uploads"),
      BETTER_AUTH_SECRET: "integration-tests-only-secret-value",
      BETTER_AUTH_URL: "http://localhost:3000",
      ENCRYPTION_KEY: "integration-tests-only-encryption-key-value",
      MOCK_PAYMENT_SECRET: "integration-tests-only-mock-secret",
      CRON_SECRET: "integration-tests-only-cron-secret",
      MAIL_FROM: "3DP <sklep@example.com>",
      ADMIN_NOTIFY_EMAIL: "admin-notify@example.com",
    },
  },
});
