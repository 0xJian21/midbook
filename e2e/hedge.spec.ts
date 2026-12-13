import { expect, test, type Page } from "@playwright/test"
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

const expand = (page: Page, u: string) => page.getByTestId(`group-${u}`).getByTestId("hedge-group-expand").click()

test("hedged group: healthy chip, no drift, funding values", async ({ page }) => {
  const row = page.getByTestId("group-HYPE")
  await expect(row).toContainText("1,000")
  await expect(row).toContainText("$60K")
  await expect(page.getByTestId("drift-HYPE")).toHaveText("0.00%")
  await expect(page.getByTestId("drift-direction-HYPE")).toHaveCount(0)
  await expect(page.getByTestId("status-HYPE")).toHaveText("Healthy")
  await expect(page.getByTestId("status-reason-HYPE")).toHaveText("Within 2% drift threshold")
  await expect(page.getByTestId("liq-distance-HYPE")).toHaveText("+50.00%")
  // 0.0000125 per hour: 0.00125% per hour, 10.95% per year. sinceOpen -12.5 means received.
  await expand(page, "HYPE")
  await expect(page.getByTestId("pf-d-funding")).toContainText("+10.95% APR")
  await expect(page.getByTestId("pf-d-since-open")).toHaveText("+$12.50")
})

test("drifted group formed from UETH spot and ETH perp", async ({ page }) => {
  const row = page.getByTestId("group-ETH")
  await expect(row).toContainText("$30K")
  await expect(row).toContainText("$21K")
  // (30000 - 21000) / 30000 * 100
  await expect(page.getByTestId("drift-ETH")).toHaveText("+30.00%")
  await expect(page.getByTestId("drift-direction-ETH")).toHaveText("under-hedged")
  await expect(row).toContainText("+$9,000")
  await expand(page, "ETH")
  await expect(page.getByTestId("pf-d-funding")).toContainText("+8.76% APR")
  await expect(page.getByTestId("pf-d-since-open")).toHaveText("-$3.20")
})

test("one chip per group: near liquidation wins over drift and is a reason line", async ({ page }) => {
  // ETH: (3300 - 3000) / 3000 = 10%, and it has drifted too.
  await expect(page.getByTestId("liq-distance-ETH")).toHaveText("+10.00%")
  await expect(page.getByTestId("status-ETH")).toHaveText("Breached")
  await expect(page.getByTestId("status-reason-ETH")).toHaveText("Near liquidation · 10% away")
  await expect(page.getByTestId("group-ETH").getByText("Near liquidation")).toHaveCount(1)
  // HYPE: 50%
  await expect(page.getByTestId("status-HYPE")).toHaveText("Healthy")
  // SOL has no liq price and no cumFunding.
  await expect(page.getByTestId("liq-distance-SOL")).toHaveText("—")
  await expect(page.getByTestId("status-SOL")).not.toHaveText("Breached")
  await expand(page, "SOL")
  await expect(page.getByTestId("pf-d-since-open")).toHaveText("—")
  await expect(page.getByTestId("pf-d-funding")).toContainText("+17.52% APR")
})

test("tiny prices keep significant digits", async ({ page }) => {
  // spot 12.30 vs perp 6.15; (0.0000184 - 0.0000123) / 0.0000123
  await expect(page.getByTestId("drift-MEME")).toHaveText("+50.00%")
  await expect(page.getByTestId("liq-distance-MEME")).toHaveText("+49.59%")
  await expand(page, "MEME")
  await expect(page.getByTestId("group-detail-MEME")).toContainText("500,000")
  await expect(page.getByTestId("group-detail-MEME")).toContainText("$0.00001000")
})

test("a spot-only coin is not a hedge group; it is a not-hedged leg", async ({ page }) => {
  await expect(page.getByTestId("group-BTC")).toHaveCount(0)
  await expect(page.getByTestId("group-USDC")).toHaveCount(0)
  await page.getByTestId("positions-segment-legs").click()
  const row = page.locator('[data-testid^="pf-row-"]', { hasText: "BTC" })
  await expect(row).toContainText("Not hedged")
  await expect(row).toContainText("0.5")
  await expect(row).toContainText("$45,000.00")
})

test("absurd liq distance gets a note and a footnote", async ({ page }) => {
  await expect(page.getByTestId("liq-distance-DOGE")).toHaveText("+1900.00%")
  await expect(page.getByTestId("liq-note-DOGE")).toBeVisible()
  await expect(page.getByTestId("liq-note-ETH")).toHaveCount(0)
  await expect(page.getByTestId("liq-footnote")).toHaveText(
    "Liq. distance above 1,000% usually means a portfolio-margin account, where the liquidation price is computed for the whole account, not this one leg.",
  )
})

test("the reason line carries its threshold as a tooltip", async ({ page }) => {
  await expect(page.getByTestId("status-reason-HYPE")).toHaveAttribute("title", "Drift within 2%")
  await expect(page.getByTestId("status-reason-MEME")).toHaveAttribute("title", "Drift above 2%")
  await expect(page.getByTestId("status-reason-ETH")).toHaveAttribute("title", "Liq. distance under 25%")
})
