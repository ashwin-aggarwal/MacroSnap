import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the local Supabase stack with the mock AI
 * provider. Start the stack first: `npm run db:start`. The web server is
 * started here with scripts/with-local-env.mjs so no env file is needed.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  workers: 4,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    actionTimeout: 15_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Uses the locally installed Google Chrome when PLAYWRIGHT_CHANNEL=chrome (no browser download needed).
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, channel: process.env.PLAYWRIGHT_CHANNEL } },
    { name: "mobile", use: { ...devices["iPhone 13"], browserName: "chromium", channel: process.env.PLAYWRIGHT_CHANNEL } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "node scripts/with-local-env.mjs npx next dev -p 3000",
        env: { MCP_ENABLED: "true" },
        url: "http://localhost:3000/api/health",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
