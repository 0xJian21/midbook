import { expect, test } from "@playwright/test"
import { dustMeta } from "./fixtures/dust"
import { mockInfo } from "./fixtures/mock-info"

test.use({ timezoneId: "UTC", locale: "en-US" })


test("small balances: unpriced and sub-$1 legs hide under one toggle", async ({ page }) => {
  const SMALL = "0x8888888888888888888888888888888888888888"
  const perp = { type: "oneWay", position: { coin: "SOL", szi: "-0.001", entryPx: "100", positionValue: "0.10", unrealizedPnl: "0", leverage: { type: "cross", value: 3 }, liquidationPx: null } }
  await mockInfo(
    page,
    { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs },
    {
      [SMALL]: {
        clearinghouseState: { marginSummary: { accountValue: "8000.00", totalMarginUsed: "0.00" }, withdrawable: "5000.00", assetPositions: [perp] },
        spotClearinghouseState: {
          balances: [
            { coin: "USDC", total: "5000.0", hold: "0.0" },
            { coin: "UETH", total: "1.0", hold: "0.0" },
            { coin: "HYPE", total: "0.01", hold: "0.0" },
            { coin: "LATINA", total: "5", hold: "0.0" },
            { coin: "RUB", total: "3", hold: "0.0" },
          ],
        },
      },
    },
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/app/portfolio?tab=positions&address=${SMALL}`)
  await page.getByTestId("positions-segment-legs").click()
  const row = (coin: string, kind = "spot") => page.getByTestId(`pf-row-${SMALL}:${kind}:${coin}`)
  await page.getByTestId("pf-sort-trigger").click()
  const toggle = page.getByTestId("pf-hide-small")
  await expect(row("UETH")).toBeVisible()
  // Hidden: HYPE, LATINA, RUB (spot-only, small or unpriced) and the dust SOL perp.
  await expect(page.getByText("Hide small balances (4 hidden)")).toBeVisible()
  for (const c of ["HYPE", "LATINA", "RUB"]) await expect(row(c)).toHaveCount(0)
  await expect(row("SOL", "perp")).toHaveCount(0)

  await toggle.click()
  for (const c of ["HYPE", "LATINA", "RUB"]) await expect(row(c)).toBeVisible()
  await expect(row("SOL", "perp")).toBeVisible()
})
