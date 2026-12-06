import { expect, test, type Page } from "@playwright/test"
import { mockAuditPosting } from "./fixtures/mock-audit"

// Everything external is mocked: the LP and Aave reads, Hyperliquid and the audit topic.
const POSITION = {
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
const RATES = { wethSupplyApr: 3.71, wethLtv: 81, wethLiquidationThreshold: 84, usdcBorrowApr: 4.16 }
const ADDRESS = "0x325444763A6C569C53E20a39C7426D2890710CAB"

async function mock(page: Page, positions: unknown[] = [POSITION]) {
  await page.addInitScript((a) => localStorage.setItem("midbook.watchlist:0x00000000000000000000000000000000000000a1", JSON.stringify([{ address: a, included: true, label: "LP book" }])), ADDRESS)
  await page.route("**/api/defi/lp?**", (r) => r.fulfill({ json: { ok: true, positions } }))
  await page.route("**/api/defi/aave", (r) => r.fulfill({ json: { ok: true, rates: RATES } }))
  await page.route("https://api.hyperliquid.xyz/info", (r) => {
    const body = r.request().postDataJSON() as { type: string }
    if (body.type === "metaAndAssetCtxs") return r.fulfill({ json: [{ universe: [{ name: "BTC", szDecimals: 5 }, { name: "ETH", szDecimals: 4 }] }, [{ markPx: "90000", funding: "0.00001" }, { markPx: "2000", funding: "0.0000125" }]] })
    return r.fulfill({ json: { ETH: "2000" } })
  })
  await page.route("**/api/execute-preview**", (r) => r.fulfill({ json: { ok: true, mid: 2000, size: 0.25 } }))
  return mockAuditPosting(page)
}

test("an LP position shows its range, fees, delta and IL, and its hedge becomes a testnet intent", async ({ page }) => {
  const posts = await mock(page)
  await page.goto("/app")
  await page.getByRole("link", { name: "LP and margin" }).click()
  await expect(page).toHaveURL(/\/app\/lp$/)
  await expect(page.getByTestId("lp-wallet")).toHaveValue(ADDRESS)
  await expect(page.getByTestId("lp-wallet").locator("option")).toHaveText(["LP book"])
  const card = page.getByTestId("lp-position")
  await expect(card).toContainText("USDC/WETH")
  await expect(card.getByTestId("lp-in-range")).toHaveText("In range")
  await expect(card).toContainText("$1,384.87")
  await expect(card.getByTestId("lp-delta")).toHaveText("5.107 ETH")
  await expect(card.getByTestId("lp-fees")).toHaveText("$3.81")

  const hedge = page.getByTestId("lp-hedge")
  await expect(hedge.getByTestId("lp-il")).toContainText("−")
  await hedge.getByTestId("lp-entry").fill("1384.87")
  await expect(hedge.getByTestId("lp-il")).toHaveText(/^-?\$0\.0\d \((−)?0\.00%\)$/)
  // Hyperliquid's mark and funding, live: 100% of 5.107 ETH at $2,000.
  await expect(hedge.getByTestId("lp-hedge-size")).toContainText("Short 5.1073 ETH ≈ $10,214.58 on Hyperliquid at $2,000.00, funding 10.95% a year")
  // Over the $500 per-order cap, the intent is stated and denied.
  await hedge.getByTestId("ph-state-perp").click()
  await expect(hedge.getByTestId("ph-perp-rule")).toContainText("Over the per-order cap of $500.00")
  await hedge.getByTestId("ph-start-over").click()
  await hedge.getByTestId("lp-hedge-slider").fill("4")
  await expect(hedge.getByTestId("lp-hedge-pct")).toHaveText("4%")
  await expect(hedge.getByTestId("lp-hedge-size")).toContainText("Short 0.2043 ETH ≈ $408.58")
  await hedge.getByTestId("ph-state-perp").click()
  await expect(hedge.getByTestId("ph-perp-rule")).toContainText("within caps")
  await hedge.getByTestId("draft-approve-ETH").click()
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["denied", "drafted", "approved"])
  await expect(hedge.getByTestId("hedera-receipt")).toBeVisible()
})

test("the spot-margin loop: both liquidation prices, health factor, net APY, and a warning near liquidation", async ({ page }) => {
  await mock(page)
  await page.goto("/app/lp")
  const loop = page.getByTestId("margin-loop")
  await expect(loop.getByTestId("loop-live")).toContainText("ETH $2,000.00 · funding 10.95% · Aave ETH supply 3.71% · USDC borrow 4.16%")
  await expect(loop.getByTestId("loop-spot")).toContainText("Health factor1.68")
  await expect(loop.getByTestId("loop-spot")).toContainText("Liquidated if ETH falls to$1,190.48")
  await expect(loop.getByTestId("loop-perp")).toContainText("≈ $2,460.00")
  await expect(loop.getByTestId("loop-apy")).toHaveText("16.77%")
  await expect(loop.getByTestId("loop-warn")).toHaveCount(0)
  await loop.getByTestId("loop-perp-leverage").fill("10")
  await expect(loop.getByTestId("loop-warn")).toContainText("Close to liquidation")
  await loop.getByTestId("loop-leverage").fill("6")
  await expect(loop.getByTestId("loop-warn")).toContainText("Aave lends at most 81% of ETH's value, so 6x is out of reach (max 5.26x).")
  await expect(loop).toContainText("Borrow $50,000.00 USDC, buy 30 ETH and supply it.")
})

test("a wallet with no positions says so, and a failed read says so", async ({ page }) => {
  await mock(page, [])
  await page.goto("/app/lp")
  await expect(page.getByTestId("lp-empty")).toHaveText("No open Uniswap v3 positions on Ethereum in this wallet.")
  await page.unroute("**/api/defi/lp?**")
  await page.route("**/api/defi/lp?**", (r) => r.fulfill({ status: 502, json: { ok: false, error: "rpc_failed" } }))
  await page.reload()
  await expect(page.getByTestId("lp-error")).toHaveText("Could not read Uniswap positions")
})

test("390px: no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mock(page)
  await page.goto("/app/lp")
  await expect(page.getByTestId("lp-hedge")).toBeVisible()
  await expect(page.getByTestId("loop-spot")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
})
