import { expect, test, type Page } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"

// The signed-out demo book (the public wallet, read live) with the info API mocked: nothing reaches Hyperliquid.
test.use({ storageState: { cookies: [], origins: [] } })

const WALLET = "0x6e25e5d971bda9799f7a5242f4720b5b3f939200"
const SPOT = `map-node-${WALLET}:spot:HYPE`
const PERP = `map-node-${WALLET}:perp:HYPE`

// A portfolio-margin account: perp accountValue is only the perp side and margin used ~ equals it.
const clearinghouse = {
  marginSummary: { accountValue: "171600.0", totalMarginUsed: "171400.0" },
  withdrawable: "0.0",
  assetPositions: [
    {
      type: "oneWay",
      position: { coin: "HYPE", szi: "-1000.0", entryPx: "60.0", positionValue: "65470.0", unrealizedPnl: "0.0", leverage: { type: "cross", value: 3 }, liquidationPx: null },
    },
  ],
}
const spotState = { balances: [{ coin: "HYPE", total: "1000.0", hold: "0.0" }], portfolioMarginEnabled: true, portfolioMarginRatio: "0.0666" }
const meta = [{ universe: [{ name: "HYPE", szDecimals: 2 }] }, [{ markPx: "65.47", funding: "0.0000125" }]]

// Like Hyperliquid, ctxs is indexed by the pair's @N index, not by its position in the universe:
// HYPE/USDC is universe position 1 (index 107), and ctxs[1] belongs to another pair.
function spotCtxs(hypePx: string) {
  const ctxs = Array.from({ length: 108 }, (_, i) => ({ coin: `@${i}`, midPx: "0.05101", markPx: "0.05101" }))
  ctxs[107] = { coin: "@107", midPx: hypePx, markPx: hypePx }
  return [
    {
      tokens: [{ name: "USDC" }, { name: "PURR" }, { name: "HYPE" }],
      universe: [
        { name: "PURR/USDC", index: 0, tokens: [1, 0] },
        { name: "@107", index: 107, tokens: [2, 0] },
      ],
    },
    ctxs,
  ]
}

async function setup(page: Page, hypePx: string) {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false }) }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spotState, metaAndAssetCtxs: meta, spotMetaAndAssetCtxs: spotCtxs(hypePx) })
}

async function dragSpotToPerp(page: Page) {
  await page.goto("/app/portfolio?tab=map")
  await expect(page.getByTestId(SPOT)).toBeVisible()
  await page.waitForTimeout(600)
  const c = async (id: string) => {
    const b = (await page.getByTestId(id).boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const a = await c(SPOT)
  const z = await c(PERP)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 20, a.y, { steps: 4 })
  await page.mouse.move(z.x, z.y, { steps: 12 })
  await page.mouse.up()
}

test("demo book: the HYPE spot mid is read by pair index and the basis is small", async ({ page }) => {
  await setup(page, "65.42")
  await dragSpotToPerp(page)
  await expect(page.getByTestId("hp-spot-mid")).toContainText("$65.42")
  await expect(page.getByTestId("hp-spot-mid")).toContainText("spot mid")
  await expect(page.getByTestId("hp-basis")).toContainText("+$0.05000 · +7.6 bps")
  await expect(page.getByTestId("hp-basis")).not.toContainText("Price mismatch")
})

test("demo book: an absurd spot mid shows a neutral mismatch, not a huge bps figure", async ({ page }) => {
  await setup(page, "0.05101")
  await dragSpotToPerp(page)
  await expect(page.getByTestId("hp-basis")).toContainText("Price mismatch")
  await expect(page.getByTestId("hp-basis")).toContainText("can't compute basis")
  await expect(page.getByTestId("hp-basis")).not.toContainText("bps")
  await expect(page.getByTestId("hp-perp-mark")).toContainText("$65.47")
})

test("demo book: a portfolio-margin account reads Healthy on the overview and the positions tab", async ({ page }) => {
  await setup(page, "65.42")
  for (const url of ["/app/portfolio", "/app/portfolio?tab=positions"]) {
    await page.goto(url)
    const margin = page.getByTestId("pf-margin")
    await expect(margin).toContainText("6.7%")
    await expect(margin).toContainText("Portfolio margin ratio")
    await expect(margin).toContainText("Healthy")
    await expect(margin).not.toContainText("Breached")
    await expect(margin).not.toContainText("of $")
  }
})

test("demo book: the Perp account card shows the portfolio margin ratio, like the top strip", async ({ page }) => {
  await setup(page, "65.42")
  await page.goto("/app/portfolio")
  await expect(page.getByTestId("pf-margin")).toContainText("6.7%")
  const card = page.getByTestId("stat-margin-used")
  await expect(card).toHaveText("6.7%")
  await expect(card.locator("xpath=preceding-sibling::dt")).toHaveText("Portfolio margin ratio")
  await expect(page.getByTestId("stat-withdrawable")).toHaveText("$0.00")
})

test("demo book at 390px: an absurd spot mid shows the neutral mismatch in the full bottom sheet", async ({ page }) => {
  await setup(page, "0.05101")
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?tab=map")
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await page.getByTestId("hp-handle").click()
  const basis = page.getByTestId("hp-basis")
  await expect(basis).toBeVisible()
  await expect(basis).toContainText("Price mismatch")
  await expect(basis).toContainText("can't compute basis")
  await expect(basis).not.toContainText("bps")
  await expect(page.getByTestId("hp-perp-mark")).toContainText("$65.47")
  const b = (await basis.boundingBox())!
  expect(b.x).toBeGreaterThanOrEqual(0)
  expect(b.x + b.width).toBeLessThanOrEqual(390)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
