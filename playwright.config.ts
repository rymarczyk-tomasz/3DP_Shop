import { defineConfig, devices } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // Several bundled Chromium instances stall on the development machine, even against a plain
  // static server, so local runs stay serial.
  workers: process.env.CI ? undefined : 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "Desktop Safari", use: { ...devices["Desktop Safari"] } },
    { name: "iPhone 15", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${port}`,
    url: `http://localhost:${port}`,
    // A reused server keeps serving an older build, so its stylesheets no longer resolve.
    reuseExistingServer: false,
    timeout: 180_000,
    // The suite checks form fields on /dev/ui, which a production build otherwise hides.
    env: { E2E_DEV_UI: "1" },
  },
});
