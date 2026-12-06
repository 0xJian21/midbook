import { defineConfig, devices } from "@playwright/test"

// PW_PORT lets parallel checkouts each run their own dev server; default 5173.
const port = Number(process.env.PW_PORT) || 5173

export default defineConfig({
  testDir: "./e2e",
  // e2e/live places a real testnet order: run it only with playwright.live.config.ts.
  testIgnore: "live/**",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // Chat needs an account (v4): every test starts signed in with a watch-only test wallet, like a finished sign-in.
    // Tests about signing in clear it with test.use({ storageState: { cookies: [], origins: [] } }).
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://127.0.0.1:${port}`,
          localStorage: [{ name: "midbook.wallet.v1", value: JSON.stringify({ address: "0x00000000000000000000000000000000000000a1", signedAt: 1 }) }],
        },
      ],
    },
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
