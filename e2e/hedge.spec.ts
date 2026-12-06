import { expect, test } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

test.beforeEach(async ({ page }) => {
  await mockInfo(page, {
    clearinghouseState: clearinghouse,
    spotClearinghouseState: spot,
    metaAndAssetCtxs: meta,
  })
  await page.goto(`/app/portfolio?tab=positions&address=${ADDRESS}`)
  await expect(page.getByRole("heading", { name: "Hedge groups" })).toBeVisible()
})

test("shows when the data was fetched", async ({ page }) => {
  await page.getByTestId("tab-overview").click()
  await expect(page.getByTestId("last-updated")).toHaveText(/^\d\d:\d\d:\d\d$/)
})

test("hedged group: no drift badge, funding values", async ({ page }) => {
  const row = page.getByTestId("group-HYPE")
  await expect(row).toContainText("1,000")
  await expect(row).toContainText("$60,000.00")
  await expect(page.getByTestId("drift-HYPE")).toHaveText("0.00%")
  await expect(page.getByTestId("drift-direction-HYPE")).toHaveCount(0)
  await expect(page.getByTestId("drift-badge-HYPE")).toHaveCount(0)
  await expect(row).toContainText("Hedged")
  // 0.0000125 per hour: 0.00125% per hour, 10.95% per year. sinceOpen -12.5 means received.
  await expect(page.getByTestId("funding-hourly-HYPE")).toHaveText("+0.00125%")
  await expect(page.getByTestId("funding-annual-HYPE")).toHaveText("+10.95%")
  await expect(page.getByTestId("funding-cum-HYPE")).toHaveText("+$12.50")
  await expect(page.getByTestId("liq-distance-HYPE")).toHaveText("+50.00%")
  await expect(page.getByTestId("liq-badge-HYPE")).toHaveCount(0)
})

test("drifted group formed from UETH spot and ETH perp", async ({ page }) => {
  const row = page.getByTestId("group-ETH")
  await expect(row).toContainText("$30,000.00")
  await expect(row).toContainText("$21,000.00")
  // (30000 - 21000) / 30000 * 100
  await expect(page.getByTestId("drift-ETH")).toHaveText("+30.00%")
  await expect(page.getByTestId("drift-badge-ETH")).toBeVisible()
  await expect(page.getByTestId("drift-direction-ETH")).toHaveText("under-hedged")
  await expect(row).not.toContainText("Hedged")
  await expect(page.getByTestId("funding-annual-ETH")).toHaveText("+8.76%")
  await expect(page.getByTestId("funding-cum-ETH")).toHaveText("-$3.20")
})

test("liquidation badge only when within 25% of mark", async ({ page }) => {
  // ETH: (3300 - 3000) / 3000 = 10%
  await expect(page.getByTestId("liq-distance-ETH")).toHaveText("+10.00%")
  await expect(page.getByTestId("liq-badge-ETH")).toBeVisible()
  // HYPE: 50%
  await expect(page.getByTestId("liq-badge-HYPE")).toHaveCount(0)
  // SOL has no liq price and no cumFunding.
  await expect(page.getByTestId("liq-distance-SOL")).toHaveText("—")
  await expect(page.getByTestId("liq-badge-SOL")).toHaveCount(0)
  await expect(page.getByTestId("funding-cum-SOL")).toHaveText("—")
  await expect(page.getByTestId("funding-annual-SOL")).toHaveText("+17.52%")
})

test("tiny prices keep significant digits", async ({ page }) => {
  const row = page.getByTestId("group-MEME")
  await expect(row).toContainText("$0.00001230")
  await expect(row).toContainText("$0.00001840")
  // spot 12.30 vs perp 6.15; (0.0000184 - 0.0000123) / 0.0000123
  await expect(page.getByTestId("drift-MEME")).toHaveText("+50.00%")
  await expect(page.getByTestId("liq-distance-MEME")).toHaveText("+49.59%")
  await page.getByTestId("position-toggle-MEME").click()
  await expect(page.getByTestId("position-detail-MEME")).toContainText("-500,000")
  await expect(page.getByTestId("position-detail-MEME")).toContainText("$0.00001000")
})

test("spot-only coin shows as an ungrouped leg", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Ungrouped legs" })).toBeVisible()
  const row = page.getByTestId("ungrouped-BTC")
  await expect(row).toContainText("Spot")
  await expect(row).toContainText("0.5")
  await expect(row).toContainText("$45,000.00")
  await expect(page.getByTestId("group-BTC")).toHaveCount(0)
  await expect(page.getByTestId("group-USDC")).toHaveCount(0)
})

test("absurd liq distance gets a note and a footnote", async ({ page }) => {
  await expect(page.getByTestId("liq-distance-DOGE")).toHaveText("+1900.00%")
  await expect(page.getByTestId("liq-note-DOGE")).toBeVisible()
  await expect(page.getByTestId("liq-note-ETH")).toHaveCount(0)
  await expect(page.getByTestId("liq-footnote")).toHaveText(
    "Liq. distance above 1,000% usually means a portfolio-margin account, where the liquidation price is computed for the whole account, not this one leg.",
  )
})

test("badges carry their threshold as a tooltip", async ({ page }) => {
  await expect(page.getByTestId("group-HYPE").getByText("Hedged")).toHaveAttribute("title", "Drift within 2%")
  await expect(page.getByTestId("drift-badge-ETH")).toHaveAttribute("title", "Drift above 2%")
  await expect(page.getByTestId("liq-badge-ETH")).toHaveAttribute("title", "Liq. distance under 25%")
})
