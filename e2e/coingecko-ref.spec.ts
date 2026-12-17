import { expect, test, type Page } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"

// The CoinGecko price check in the hedge preview, on the public wallet with the info API and /api mocked:
// nothing reaches Hyperliquid or CoinGecko.
test.use({ storageState: { cookies: [], origins: [] } })

const WALLET = "0x6e25e5d971bda9799f7a5242f4720b5b3f939200"
const SPOT = `map-node-${WALLET}:spot:HYPE`
const PERP = `map-node-${WALLET}:perp:HYPE`

const clearinghouse = {
  marginSummary: { accountValue: "171600.0", totalMarginUsed: "171400.0" },
  withdrawable: "0.0",
  assetPositions: [{ type: "oneWay", position: { coin: "HYPE", szi: "-1000.0", entryPx: "60.0", positionValue: "65470.0", unrealizedPnl: "0.0", leverage: { type: "cross", value: 3 }, liquidationPx: null } }],
}
const spotState = { balances: [{ coin: "HYPE", total: "1000.0", hold: "0.0" }], portfolioMarginEnabled: true, portfolioMarginRatio: "0.0666" }
const meta = [{ universe: [{ name: "HYPE", szDecimals: 2 }] }, [{ markPx: "65.47", funding: "0.0000125" }]]
const spotCtxs = [
  { tokens: [{ name: "USDC" }, { name: "HYPE" }], universe: [{ name: "@107", index: 0, tokens: [1, 0] }] },
  [{ coin: "@107", midPx: "65.42", markPx: "65.42" }],
]

async function openPreview(page: Page, reference: { status: number; body: unknown }, width = 1440) {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }))
  await page.route("**/api/market/reference**", (route) => route.fulfill({ status: reference.status, contentType: "application/json", body: JSON.stringify(reference.body) }))
  await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spotState, metaAndAssetCtxs: meta, spotMetaAndAssetCtxs: spotCtxs })
  await page.goto("/app/portfolio?tab=map")
  await expect(page.getByTestId(SPOT)).toBeVisible()
  await page.waitForTimeout(600)
  const c = async (id: string) => {
    const b = (await page.getByTestId(id).boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const a = await c(SPOT)
  const z = await c(PERP)
  if (width === 1440) {
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(a.x + 20, a.y, { steps: 4 })
    await page.mouse.move(z.x, z.y, { steps: 12 })
    await page.mouse.up()
  } else {
    await page.getByTestId(SPOT).click()
    await page.getByTestId(PERP).click()
  }
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  if (width !== 1440) await page.getByTestId("hp-handle").click()
}

const prices = (cg: number) => ({ status: 200, body: { ok: true, prices: [{ coin: "HYPE", cgPriceUsd: cg, lastUpdatedAt: 1, fetchedAt: 1, stale: false }] } })

test("the row shows the CoinGecko price and both gaps, with attribution", async ({ page }) => {
  await openPreview(page, prices(65.4))
  const row = page.getByTestId("hp-cg-ref")
  await expect(row).toContainText("CoinGecko ref $65.40")
  await expect(row).toContainText("spot vs CG +3.1 bps")
  await expect(row).toContainText("perp vs CG +10.7 bps")
  await expect(row).not.toContainText("Check price")
  const credit = page.getByRole("link", { name: "Data provided by CoinGecko" })
  await expect(credit).toBeVisible()
  await expect(credit).toHaveAttribute("href", "https://www.coingecko.com")
})

test("a large gap says Check price in words", async ({ page }) => {
  await openPreview(page, prices(60))
  await expect(page.getByTestId("hp-cg-ref")).toContainText("spot vs CG +903.3 bps")
  await expect(page.getByTestId("hp-cg-ref")).toContainText("Check price")
})

test("a 502 shows CoinGecko unavailable while basis and funding still render", async ({ page }) => {
  await openPreview(page, { status: 502, body: { ok: false, error: "upstream_failed" } })
  await expect(page.getByTestId("hp-cg-ref")).toHaveText("CoinGecko unavailable")
  await expect(page.getByTestId("hp-basis")).toContainText("+$0.05000 · +7.6 bps")
  await expect(page.getByTestId("hp-funding")).toContainText("APR")
  await expect(page.getByRole("link", { name: "Data provided by CoinGecko" })).toBeVisible()
})

for (const width of [1440, 390]) {
  test(`${width}px: each value and its bps unit stay on one line`, async ({ page }) => {
    await openPreview(page, prices(60), width)
    const row = page.getByTestId("hp-cg-ref")
    await expect(row).toContainText("Check price")
    await page.waitForTimeout(400)
    if (process.env.CG_SHOTS) await row.screenshot({ path: `${process.env.CG_SHOTS}-${width}.png` })
    const segs = row.locator("[data-cg-seg]")
    expect(await segs.count()).toBe(4)
    // A segment that wraps mid-way has client rects on different lines (different tops).
    const lines = await segs.evaluateAll((els) => els.map((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.top))).size))
    expect(lines).toEqual([1, 1, 1, 1])
    const box = (await row.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(width)
  })
}
