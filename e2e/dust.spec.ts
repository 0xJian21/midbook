import { expect, test } from "@playwright/test"
import { DUSTY, dusty, dustMeta } from "./fixtures/dust"
import { mockInfo } from "./fixtures/mock-info"

test("balances under $1 hide behind a toggle with the count; totals do not change", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockInfo(page, { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs }, { [DUSTY]: dusty })
  await page.goto(`/app/portfolio?address=${DUSTY}`)
  await expect(page.getByTestId("stat-account-value")).toHaveText("$5,000.00")
  await expect(page.getByTestId("stat-withdrawable")).toHaveText("$5,000.00")
  await page.getByTestId("tab-positions").click()
  await page.getByTestId("positions-segment-legs").click()

  const row = (coin: string) => page.getByTestId(`pf-row-${DUSTY}:spot:${coin}`)
  await page.getByTestId("pf-sort-trigger").click()
  const toggle = page.getByTestId("pf-hide-small")
  await expect(row("USDC")).toContainText("5,000 USDC")
  await expect(page.getByText("Hide small balances (4 hidden)")).toBeVisible()
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  for (const coin of ["HYPE", "UETH", "SOL", "USDT0"]) await expect(row(coin)).toHaveCount(0)

  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  for (const coin of ["HYPE", "UETH", "SOL", "USDT0"]) await expect(row(coin)).toBeVisible()
  await expect(row("USDC")).toBeVisible()

  await toggle.click()
  await expect(row("HYPE")).toHaveCount(0)
})
