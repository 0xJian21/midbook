import { expect, test } from "@playwright/test"
import { dustMeta } from "./fixtures/dust"
import { mockInfo } from "./fixtures/mock-info"

test.use({ timezoneId: "UTC", locale: "en-US" })


test("small balances: unpriced and sub-$1 rows hide in Positions and Ungrouped legs under one toggle", async ({ page }) => {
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
  await page.goto(`/app/portfolio?address=${SMALL}`)
  const toggle = page.getByTestId("small-balances-toggle")
  const total = page.getByTestId("stat-account-value")
  await expect(page.getByTestId("position-ETH")).toBeVisible()
  await expect(page.getByTestId("ungrouped-ETH")).toBeVisible()
  // Hidden: HYPE, LATINA, RUB (spot-only, small or unpriced) and the dust SOL perp in Ungrouped legs.
  await expect(toggle).toHaveText("Show small balances (4)")
  for (const c of ["HYPE", "LATINA", "RUB"]) {
    await expect(page.getByTestId(`position-${c}`)).toHaveCount(0)
    await expect(page.getByTestId(`ungrouped-${c}`)).toHaveCount(0)
  }
  await expect(page.getByTestId("ungrouped-SOL")).toHaveCount(0)
  const before = await total.textContent()

  await toggle.click()
  await expect(toggle).toHaveText("Hide small balances")
  for (const c of ["HYPE", "LATINA", "RUB"]) {
    await expect(page.getByTestId(`position-${c}`)).toBeVisible()
    await expect(page.getByTestId(`ungrouped-${c}`)).toBeVisible()
  }
  await expect(page.getByTestId("ungrouped-SOL")).toBeVisible()
  await expect(total).toHaveText(before!)
})
