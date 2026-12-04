import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: "./e2e",
  // e2e/live places a real testnet order: run it only with playwright.live.config.ts.
  testIgnore: "live/**",
  use: {
    baseURL: "http://127.0.0.1:5173",
  },
  webServer: {
    command: "pnpm dev --host 127.0.0.1 --port 5173",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: !process.env.CI,
    // Unrouted tests can never reach Hedera.
    env: { MIDBOOK_AUDIT_OFFLINE: "1" },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
})
