import { execSync, spawn, type ChildProcess } from "node:child_process"
import { expect, test } from "@playwright/test"

// Runs the built dist through server/prod.ts (what `pnpm start` runs) on its own port, offline, with no operator env.
// Not through pnpm: SIGTERM would stop only the wrapper, and the orphaned server would answer the next run with old code.
const PORT = 4179
const base = `http://127.0.0.1:${PORT}`
let proc: ChildProcess

test.beforeAll(async () => {
  execSync("pnpm build", { stdio: "ignore" })
  proc = spawn(process.execPath, ["--import", "tsx", "server/prod.ts"], {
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
  await page.goto(`${base}/app/portfolio?demo=1&tab=positions`)
  await expect(page.getByTestId("group-SOL")).toBeVisible()
  // The order size ships in the production build too (#40 item 2).
  await page.getByTestId("group-SOL").getByTestId("hedge-group-expand").click()
  await expect(page.getByTestId("intent-notional")).toBeVisible()
  const r = await fetch(`${base}/api/audit`)
  expect(r.status).toBe(200)
  expect(await r.json()).toEqual({ configured: false, events: [] })
})

test("prod server mounts /api/quote and /api/ens behind the origin guard (offline: no RPC call)", async () => {
  const origin = { Origin: base }
  for (const path of ["/api/quote?underlying=ETH&amount=3", "/api/ens?address=0xd8da6bf26964af9d7eed9e03e53415d37aa96045"]) {
    const r = await fetch(`${base}${path}`, { headers: origin })
    expect(r.status).toBe(502)
    expect(await r.json()).toEqual({ ok: false, error: "rpc_failed" })
    expect((await fetch(`${base}${path}`, { headers: { Origin: "http://evil.example" } })).status).toBe(403)
  }
})
