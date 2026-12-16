import { expect, test } from "@playwright/test"
import {
  ADDRESS,
  clearinghouse,
  emptyClearinghouse,
  emptySpot,
  meta,
  spot,
} from "./fixtures/portfolio"
import { mockInfo } from "./fixtures/mock-info"

test("filled portfolio", async ({ page }) => {
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spot, metaAndAssetCtxs: meta })
  await page.goto(`/app/portfolio?address=${ADDRESS}`)

  await expect(page.getByText("$12,345.67")).toBeVisible()
  await expect(page.getByText("$1,500.00")).toBeVisible()
  await expect(page.getByText("$8,000.50")).toBeVisible()
  await page.getByTestId("tab-positions").click()

  // The hedge group, then its legs.
  const hype = page.getByTestId("group-HYPE")
  await expect(hype).toContainText("long spot + short perp")
  await expect(hype).toContainText("100.5")
  await hype.getByTestId("hedge-group-expand").click()
  const hypeDetail = page.getByTestId("group-detail-HYPE")
  await expect(hypeDetail).toContainText("100.5 HYPE")
  await expect(hypeDetail).toContainText("$30.00")
  await expect(hypeDetail).toContainText("$3,015.00")
  await expect(hypeDetail).toContainText("cross 3x")
  await expect(hypeDetail).toContainText("—")

  await page.getByTestId("positions-segment-legs").click()
  const eth = page.locator('[data-testid^="pf-row-"][data-testid$=":perp:ETH"]')
  await expect(eth).toContainText("Short")
  await expect(eth).toContainText("+$40.10")
  await eth.click()
  await expect(page.locator('[data-testid^="pf-detail-"]')).toContainText("$3,600.50")

  await expect(page.locator('[data-testid$=":spot:USDC"]')).toContainText("5,000 USDC")
  await expect(page.locator('[data-testid$=":spot:DUST"]')).toHaveCount(0)
  await expect(page.getByText("DUST")).toHaveCount(0)
})

test("submitting an address updates the URL and loads", async ({ page }) => {
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spot, metaAndAssetCtxs: meta })
  await page.goto("/app/portfolio")
  await page.getByLabel("Wallet address").fill(ADDRESS)
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`address=${ADDRESS}`))
  await expect(page.getByText("$12,345.67")).toBeVisible()
})

test("empty portfolio", async ({ page }) => {
  await mockInfo(page, {
    clearinghouseState: emptyClearinghouse,
    spotClearinghouseState: emptySpot,
    metaAndAssetCtxs: meta,
  })
  await page.goto(`/app/portfolio?tab=positions&address=${ADDRESS}`)
  await expect(page.getByText("No perp positions or spot balances")).toBeVisible()
})

test("API error", async ({ page }) => {
  await mockInfo(page, "fail")
  await page.goto(`/app/portfolio?tab=positions&address=${ADDRESS}`)
  await expect(page.getByTestId("status-strip")).toContainText("HTTP 500")
})

test("invalid address makes no request", async ({ page }) => {
  const calls = await mockInfo(page, {
    clearinghouseState: clearinghouse,
    spotClearinghouseState: spot,
    metaAndAssetCtxs: meta,
  })
  await page.goto("/app/portfolio?tab=positions")
  await page.getByLabel("Wallet address").fill("0x123")
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("Invalid address")
  expect(calls).toEqual([])
})
