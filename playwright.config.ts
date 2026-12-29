import "dotenv/config";
import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { operatorTestEnv } from "./tests/setup/operator-env";
import { e2eMeasurementId, refusedAnalytics } from "./tests/e2e/consent-state";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "./tests/e2e/database-url";

// The app under test talks to the e2e database only (README, "Osobna baza e2e").
const databaseUrl = e2eDatabaseUrl();
assertSafeE2eDatabase(databaseUrl);

// Tests run over HTTPS through scripts/e2e-https-proxy.mjs, because WebKit never sends Secure
// cookies, such as __Host-cart, back to http://localhost. The app itself has no test switch.
const port = 3100;
const appPort = 3101;

// With ignoreHTTPSErrors alone Chromium still refuses the proxy's certificate on every new
// connection and sends the request again, which now and then ended in ERR_TOO_MANY_RETRIES and a
// page without its stylesheet (issue #13). This flag accepts the certificate the first time.
const chromiumOptions = { launchOptions: { args: ["--ignore-certificate-errors"] } };

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  // Several bundled Chromium instances stall on the development machine, even against a plain
  // static server, so local runs stay serial: one worker. CI keeps Playwright's default.
  workers: process.env.CI ? undefined : 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // After a failed local run the second reporter copies test-results/ outside the repository,
  // because the next run empties that folder (README, "Znane problemy w testach e2e").
  reporter: [["list"], ["./tests/e2e/keep-traces-reporter.ts"]],
  use: {
    baseURL: `https://localhost:${port}`,
    // Only the throwaway certificate of the e2e proxy.
    ignoreHTTPSErrors: true,
    // Everyone has already refused analytics, so the cookie banner covers nothing. The tests of the
    // banner start without this cookie (tests/e2e/cookie-consent.spec.ts).
    storageState: refusedAnalytics(port),
    // CI retries once and keeps the trace of the retry. Local runs have no retries, so a failure
    // keeps its trace (network log included) for a later look.
    trace: process.env.CI ? "on-first-retry" : "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...chromiumOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...chromiumOptions } },
    { name: "Desktop Safari", use: { ...devices["Desktop Safari"] } },
    { name: "iPhone 15", use: { ...devices["iPhone 15"] } },
  ],
  webServer: [
    {
      // A fresh e2e database first (migrations and seed), because the build prerenders the
      // catalogue from it. The development database is never touched (README, "Testy e2e").
      command: `npx tsx scripts/e2e-database.mts && npm run build && npm run start -- --port ${appPort}`,
      url: `http://localhost:${appPort}`,
      // A reused server keeps serving an older build, so its stylesheets no longer resolve.
      reuseExistingServer: false,
      timeout: 180_000,
      // The suite checks form fields on /dev/ui, which a production build otherwise hides, and
      // pays through the mock providers, which a production build otherwise refuses.
      env: {
        // No operator keys from a developer's .env either: the panel lists what is configured.
        ...operatorTestEnv,
        DATABASE_URL: databaseUrl,
        E2E_DEV_UI: "1",
        E2E_MOCK_PROVIDERS: "1",
        // Named here, so a developer's .env with a sandbox operator never leaks into the suite.
        PAYMENT_PROVIDER: "mock",
        // Better Auth lives at the HTTPS address of the proxy; Google stays off (no real
        // Google account in tests).
        BETTER_AUTH_URL: `https://localhost:${port}`,
        BETTER_AUTH_SECRET: "e2e-only-better-auth-secret-not-a-secret",
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
        SHIPPING_PROVIDER: "mock",
        // The checkout offers the broker's map; tests/e2e/pickup-map.spec.ts serves a stub script.
        E2E_MOCK_PICKUP_MAP: "1",
        // Google's script is a stub in tests/e2e/cookie-consent.spec.ts.
        GA4_MEASUREMENT_ID: e2eMeasurementId,
        MOCK_PAYMENT_SECRET: "e2e-only-mock-payment-secret",
        CRON_SECRET: "e2e-only-cron-secret-not-a-real-secret-value",
        // Production builds refuse to start without it (src/lib/env-check.ts).
        IDENTITY_HMAC_KEY: "e2e-only-identity-hmac-key-not-a-secret-value",
        // Payment redirects come back to the HTTPS proxy, while webhooks go straight to the app,
        // because the server does not trust the proxy's throwaway certificate.
        NEXT_PUBLIC_SITE_URL: `https://localhost:${port}`,
        PAYMENT_NOTIFY_BASE_URL: `http://localhost:${appPort}`,
        // E-mails go to Mailpit (docker compose up -d mailpit locally, a service in CI), where
        // tests read them through its API.
        // Photos added by the tests, away from the developer's own uploads/ folder.
        STORAGE_DRIVER: "local",
        UPLOADS_DIR: path.join(os.tmpdir(), "3dp-shop-e2e-uploads"),
        SMTP_HOST: "localhost",
        SMTP_PORT: "1025",
        SMTP_USER: "",
        MAIL_FROM: "3DP <sklep@example.com>",
        ADMIN_NOTIFY_EMAIL: "e2e-admin@example.com",
      },
    },
    {
      command: `node scripts/e2e-https-proxy.mjs ${port} ${appPort}`,
      url: `https://localhost:${port}`,
      ignoreHTTPSErrors: true,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
