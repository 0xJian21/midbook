import { expect, test } from "@playwright/test"
import { clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

// v7: a fresh, signed-out browser (no cookies, no localStorage) opens Portfolio and LP on the public demo book.
// Hyperliquid, the LP read and Aave are mocked: nothing reaches a live API.
test.use({ storageState: { cookies: [], origins: [] } })

const LP = {
  tokenId: "1417468",
  token0: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", symbol: "USDC", decimals: 6 },
  token1: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", symbol: "WETH", decimals: 18 },
  fee: 500,
  tickLower: 203450,
  tickUpper: 204560,
  tick: 203986,
  price: 0.0007220900808197052,
  priceLower: 0.0006843519005711038,
  priceUpper: 0.0007646870844521293,
  liquidity: "7177053266923356",
  amount0: 7545.6088704226595,
  amount1: 5.107287562986523,
  fees0: 1.93765,
  fees1: 0.001350018859172767,
}
const DEMO_LP = "0x325444763a6c569c53e20a39c7426d2890710cab"

test("signed out, Portfolio opens on the demo wallet with its live value and Link your wallet", async ({ page }) => {
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spot, metaAndAssetCtxs: meta })
  await page.goto("/app/portfolio")
  await expect(page.getByTestId("demo-wallet-banner")).toContainText("You're viewing a demo book")
  await expect(page.getByTestId("link-your-wallet")).toBeVisible()
  await expect(page.getByTestId("stat-account-value")).toHaveText("$98,765.43")
  await expect(page.getByTestId("wallets-empty")).toHaveCount(0)
  // An empty list left by an earlier visit still opens on the demo book.
  await page.evaluate(() => localStorage.setItem("midbook.watchlist", "[]"))
  await page.reload()
  await expect(page.getByTestId("demo-wallet-banner")).toBeVisible()
})

test("signed out, LP opens on the demo LP wallet with the four dollar lines and the margin card", async ({ page }) => {
  await page.route("**/api/defi/lp?**", (r) =>
    r.fulfill({ json: { ok: true, positions: new URL(r.request().url()).searchParams.get("address")?.toLowerCase() === DEMO_LP ? [LP] : [] } }),
  )
  await page.route("**/api/defi/aave", (r) => r.fulfill({ json: { ok: true, rates: { wethSupplyApr: 3.71, wethLtv: 81, wethLiquidationThreshold: 84, usdcBorrowApr: 4.16 } } }))
  await page.route("https://api.hyperliquid.xyz/info", (r) =>
    r.fulfill({ json: [{ universe: [{ name: "BTC", szDecimals: 5 }, { name: "ETH", szDecimals: 4 }] }, [{ markPx: "90000", funding: "0.00001" }, { markPx: "1385", funding: "0.0000125" }]] }),
  )
  await page.goto("/app/lp")
  await expect(page.getByTestId("lp-wallet")).toHaveValue(new RegExp(DEMO_LP, "i"))
  const ex = page.getByTestId("lp-explainer")
  await expect(ex.locator("li")).toHaveCount(4)
  await expect(ex).toContainText("so you are long ETH")
  await expect(page.getByTestId("lp-explainer-net")).toContainText("you keep the fees")
  await expect(page.getByTestId("margin-loop").locator("input").first()).toBeVisible()
})

test("the signals panel widens by about the drag distance", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app")
  await page.getByTestId("signals-toggle").click()
  const aside = page.getByTestId("signals-aside")
  // Let the slide-in finish, so the handle is where it will stay.
  await expect.poll(async () => (await aside.boundingBox())!.x + (await aside.boundingBox())!.width).toBeCloseTo(1440, 0)
  const before = (await aside.boundingBox())!.width
  const h = (await page.getByTestId("signals-resize").boundingBox())!
  await page.mouse.move(h.x + h.width / 2, 400)
  await page.mouse.down()
  await page.mouse.move(h.x + h.width / 2 - 250, 400, { steps: 10 })
  await page.mouse.up()
  const after = (await aside.boundingBox())!.width
  expect(after - before).toBeGreaterThan(230)
  expect(after - before).toBeLessThan(270)
})

test("/intro shows the first slide, advances on its own, and a click skips ahead", async ({ page }) => {
  await page.goto("/intro")
  const intro = page.getByTestId("intro")
  await expect(intro).toHaveAttribute("data-slide", "0")
  await expect(intro).toContainText("Your hedge drifts every day.")
  await expect(intro).toHaveAttribute("data-slide", "1", { timeout: 7000 })
  await intro.click()
  await expect(intro).toHaveAttribute("data-slide", "2")
})
