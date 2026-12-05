import { expect, test } from "@playwright/test"
import { DUSTY, dusty, dustMeta } from "./fixtures/dust"
import { mockInfo } from "./fixtures/mock-info"

test("balances under $1 hide behind a toggle with the count; totals do not change", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockInfo(page, { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs }, { [DUSTY]: dusty })
  await page.goto(`/app/portfolio?address=${DUSTY}`)

  const toggle = page.getByTestId("small-balances-toggle")
  await expect(page.getByTestId("position-USDC")).toContainText("5,000 USDC")
  await expect(toggle).toHaveText("Show small balances (4)")
  await expect(toggle).toHaveAttribute("aria-pressed", "false")
  for (const coin of ["HYPE", "ETH", "SOL", "USDT0"]) await expect(page.getByTestId(`position-${coin}`)).toHaveCount(0)
  await expect(page.getByTestId("stat-account-value")).toHaveText("$5,000.00")
  await expect(page.getByTestId("stat-withdrawable")).toHaveText("$5,000.00")

  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  for (const coin of ["HYPE", "ETH", "SOL", "USDT0"]) await expect(page.getByTestId(`position-${coin}`)).toBeVisible()
  await expect(page.getByTestId("position-USDC")).toBeVisible()
  await expect(page.getByTestId("stat-account-value")).toHaveText("$5,000.00")

  await toggle.click()
  await expect(page.getByTestId("position-HYPE")).toHaveCount(0)
})
