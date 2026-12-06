import { type Server } from "node:http"
import path from "node:path"
import { expect, test } from "@playwright/test"
import { createProdServer } from "../server/prod-server.ts"

// The production server's real guard, with Hyperliquid mocked: nothing here reaches the network.
// Needs `pnpm build` first (as CI does). The browser sends no Origin on a same-origin GET, so this
// proves the real card still gets the live price through the same-origin allowlist.
let server: Server
let base: string
let upstream: string[] = []

const hl = (async (_url: unknown, init?: RequestInit) => {
  const type = JSON.parse(String(init?.body)).type
  upstream.push(type)
  return new Response(JSON.stringify(type === "meta" ? { universe: [{ name: "SOL", szDecimals: 2 }] } : { SOL: "64.928" }))
}) as typeof fetch

test.beforeAll(async () => {
  server = createProdServer({ distDir: path.resolve("dist"), env: {}, fetch: hl })
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

test.afterAll(() => new Promise<void>((r) => server.close(() => r())))
test.beforeEach(() => {
  upstream = []
})

test("the real intent card shows the live-price label through the guarded preview", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${base}/app/portfolio?demo=1&tab=positions`)
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-price-SOL")).toContainText("Size at the live testnet price, $64.93 per SOL")
  expect(upstream.length).toBeGreaterThan(0)
})

test("a foreign origin or a bare request is refused before any upstream call", async () => {
  const url = `${base}/api/execute-preview?market=SOL&side=sell&notional=15`
  expect((await fetch(url, { headers: { Origin: "http://evil.example" } })).status).toBe(403)
  expect((await fetch(url)).status).toBe(403)
  expect(upstream).toEqual([])
})
