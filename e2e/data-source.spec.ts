import { expect, test, type Page } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

const explained = {
  whatsOff: "ETH drift is 30.00%, far over the 2% threshold.",
  whyItMatters: "About $9,000.00 of ETH is not offset by the short.",
  safeToIgnore: "Funding earned of $8.25 is small.",
  source: "template",
}

async function mockExplain(page: Page) {
  const bodies: string[] = []
  await page.route("**/api/explain", (route, request) => {
    bodies.push(request.postData() ?? "")
    return route.fulfill({ json: explained })
  })
  return bodies
}

test("demo view is labelled, shows demo groups and never calls the info API", async ({ page }) => {
  await page.route("https://api.hyperliquid.xyz/info", () => {
    throw new Error("the demo view must not call the Hyperliquid API")
  })
  const bodies = await mockExplain(page)
  await page.goto("/app/portfolio?demo=1")

  await expect(page.getByTestId("data-source-badge")).toHaveText("Demo")
  await page.getByTestId("tab-positions").click()
  await expect(page.getByTestId("group-HYPE")).toBeVisible()
  await expect(page.getByTestId("status-ETH")).toHaveText("Drifting")
  await expect(page.getByTestId("status-SOL")).toHaveText("Breached")
  await expect(page.getByTestId("status-reason-SOL")).toContainText("Near liquidation")
  await expect(page.getByTestId("status-HYPE")).toHaveText("Healthy")

  await page.getByTestId("explain-ETH").click()
  await expect(page.getByTestId("explain-data-source")).toHaveText("Demo")
  expect(JSON.parse(bodies[0]).input).toMatchObject({ underlying: "ETH", spotNotionalUsd: 30000 })
})

test("the idle state shows no badge and no sample data", async ({ page }) => {
  await page.goto("/app/portfolio")
  await expect(page.getByTestId("wallets-empty")).toBeVisible()
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "View demo" })).toHaveCount(1)
})

test("live data is labelled Live in the badge and the panel", async ({ page }) => {
  await mockInfo(page, { clearinghouseState: clearinghouse, spotClearinghouseState: spot, metaAndAssetCtxs: meta })
  await mockExplain(page)
  await page.goto(`/app/portfolio?address=${ADDRESS}`)
  await expect(page.getByTestId("data-source-badge")).toHaveText("Live")
  await page.getByTestId("tab-positions").click()
  await page.getByTestId("explain-ETH").click()
  await expect(page.getByTestId("explain-data-source")).toHaveText("Live")
})

test("invalid address and error states show no badge", async ({ page }) => {
  await page.goto("/app/portfolio?tab=positions&address=0x123")
  await expect(page.getByRole("alert")).toContainText("Invalid address")
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)

  await mockInfo(page, "fail")
  await page.goto(`/app/portfolio?tab=positions&address=${ADDRESS}`)
  await expect(page.getByTestId("status-strip")).toContainText("HTTP 500")
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
})
