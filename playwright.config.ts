import { defineConfig, devices } from "@playwright/test"

// PW_PORT lets parallel checkouts each run their own dev server; default 5173.
const port = Number(process.env.PW_PORT) || 5173

export default defineConfig({
  testDir: "./e2e",
  // e2e/live places a real testnet order: run it only with playwright.live.config.ts.
  testIgnore: "live/**",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
  },
  webServer: {
    command: `pnpm dev --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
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
