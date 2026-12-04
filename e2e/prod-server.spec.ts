import { execSync, spawn, type ChildProcess } from "node:child_process"
import { expect, test } from "@playwright/test"

// Runs the built dist through `pnpm start` on its own port, offline, with no operator env.
const PORT = 4179
const base = `http://127.0.0.1:${PORT}`
let proc: ChildProcess

test.beforeAll(async () => {
  execSync("pnpm build", { stdio: "ignore" })
  proc = spawn("pnpm", ["start"], {
    env: { ...process.env, MIDBOOK_SERVER_PORT: String(PORT), MIDBOOK_AUDIT_OFFLINE: "1" },
    stdio: "ignore",
  })
  await expect.poll(() => fetch(base).then((r) => r.ok, () => false), { timeout: 30_000 }).toBe(true)
})

test.afterAll(() => {
  proc.kill("SIGTERM")
})

test("prod server serves the landing page, the SPA fallback and the offline audit API", async ({ page }) => {
  await page.goto(`${base}/`)
  await expect(page.locator("body")).not.toBeEmpty()
  await page.goto(`${base}/app?demo=1`)
  await expect(page.getByText("Demo data").first()).toBeVisible()
  // The testnet order size ships in the production build too (#40 item 2).
  await expect(page.getByTestId("intent-notional")).toBeVisible()
  const r = await fetch(`${base}/api/audit`)
  expect(r.status).toBe(200)
  expect(await r.json()).toEqual({ configured: false, network: "testnet", topicId: null, events: [] })
})
