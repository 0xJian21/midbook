import { expect, test, type Page } from "@playwright/test"
import {
  ADDRESS,
  clearinghouse,
  emptyClearinghouse,
  emptySpot,
  spot,
} from "./fixtures/portfolio"

const INFO = "https://api.hyperliquid.xyz/info"

// Mocks the info API by request type and counts calls. Nothing reaches the live API.
async function mockInfo(
  page: Page,
  responses: { clearinghouseState: unknown; spotClearinghouseState: unknown } | "fail",
) {
  const calls: string[] = []
  await page.route(INFO, (route) => {
    const type = route.request().postDataJSON().type as string
    calls.push(type)
    if (responses === "fail") return route.fulfill({ status: 500, body: "boom" })
    return route.fulfill({
      json: responses[type as keyof typeof responses],
    })
  })
  return calls
}

test("filled portfolio", async ({ page }) => {
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spot })
  await page.goto(`/app?address=${ADDRESS}`)

  await expect(page.getByText("$12,345.67")).toBeVisible()
  await expect(page.getByText("$1,500.00")).toBeVisible()
  await expect(page.getByText("$8,000.50")).toBeVisible()

  const hype = page.getByRole("row", { name: /^HYPE -100.5/ })
  await expect(hype).toContainText("$30.00")
  await expect(hype).toContainText("$3,015.00")
  await expect(hype).toContainText("-$25.25")
  await expect(hype).toContainText("3x cross")
  await expect(hype).toContainText("—")

  const eth = page.getByRole("row", { name: /^ETH -1.5/ })
  await expect(eth).toContainText("+$40.10")
  await expect(eth).toContainText("$3,600.50")

  await expect(page.getByRole("row", { name: /^USDC 5,000/ })).toBeVisible()
  await expect(page.getByRole("row", { name: /^HYPE 100.5 10/ })).toBeVisible()
  await expect(page.getByRole("cell", { name: "DUST" })).toHaveCount(0)
})

test("submitting an address updates the URL and loads", async ({ page }) => {
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spot })
  await page.goto("/app")
  await page.getByLabel("Wallet address").fill(ADDRESS)
  await page.getByRole("button", { name: "Load" }).click()
  await expect(page).toHaveURL(new RegExp(`address=${ADDRESS}`))
  await expect(page.getByText("$12,345.67")).toBeVisible()
})

test("empty portfolio", async ({ page }) => {
  await mockInfo(page, {
    clearinghouseState: emptyClearinghouse,
    spotClearinghouseState: emptySpot,
  })
  await page.goto(`/app?address=${ADDRESS}`)
  await expect(page.getByText("No perp positions or spot balances")).toBeVisible()
})

test("API error", async ({ page }) => {
  await mockInfo(page, "fail")
  await page.goto(`/app?address=${ADDRESS}`)
  await expect(page.getByRole("alert")).toContainText("HTTP 500")
})

test("invalid address makes no request", async ({ page }) => {
  const calls = await mockInfo(page, {
    clearinghouseState: clearinghouse,
    spotClearinghouseState: spot,
  })
  await page.goto("/app")
  await page.getByLabel("Wallet address").fill("0x123")
  await page.getByRole("button", { name: "Load" }).click()
  await expect(page.getByRole("alert")).toContainText("Invalid address")
  expect(calls).toEqual([])
})
