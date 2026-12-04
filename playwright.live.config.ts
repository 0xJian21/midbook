import { defineConfig, devices } from "@playwright/test"

// M7 live proof ONLY: places one real order on Hyperliquid TESTNET and posts to the Hedera testnet
// topic. The operator runs it by hand (`pnpm test:live:m7`); it is not part of `pnpm test` or CI.
// The dev server gets .env through node --env-file, so HL_TESTNET_* and HEDERA_* stay server-side.
export default defineConfig({
  testDir: "./e2e/live",
  timeout: 180_000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5174" },
  webServer: {
    command: "node --env-file-if-exists=.env node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174 --strictPort",
    url: "http://127.0.0.1:5174",
    // Always this worktree's own server: its process holds the approval the execute step checks.
    reuseExistingServer: false,
    env: { MIDBOOK_AUDIT_OFFLINE: "" },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
})
