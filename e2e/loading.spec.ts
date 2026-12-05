import { expect, test, type Page } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, NOW, ONE, perUser } from "./fixtures/snapshot"

test.use({ timezoneId: "UTC", locale: "en-US" })
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW))
})

const net = (p: Page) => p.getByTestId("snapshot-net")
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true })
const INFO = "https://api.hyperliquid.xyz/info"

test("a range click shows Loading, never the failed copy, then the figures without a second click", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  let delay = false
  await page.route(INFO, async (route) => {
    const { type } = route.request().postDataJSON() as { type: string }
    if (delay && (type === "userFunding" || type === "userFillsByTime")) await new Promise((r) => setTimeout(r, 400))
    return route.fallback()
  })
  await page.goto(`/app/portfolio?address=${ONE}`)
  await expect(net(page)).toHaveText("+$38.60")
  delay = true
  await button(page, "All").click()
  await expect(page.getByTestId("snapshot-loading")).toBeVisible()
  await expect(page.getByTestId("snapshot-chart-loading")).toBeVisible()
  await expect(page.getByTestId("snapshot-chart-unavailable")).toHaveCount(0)
  await expect(page.getByText("History is unavailable")).toHaveCount(0)
  // All walks older windows one call at a time, each delayed here.
  await expect(net(page)).toHaveText("+$138.60", { timeout: 20_000 })
  await expect(page.getByTestId("snapshot-loading")).toHaveCount(0)
  // A complete 30D covers 7D: data at once, no loading, no error.
  await button(page, "30D").click()
  await expect(net(page)).toHaveText("+$38.60")
  await button(page, "7D").click()
  await expect(net(page)).toHaveText("−$7.40")
  await expect(page.getByTestId("snapshot-loading")).toHaveCount(0)
  await expect(page.getByTestId("snapshot-chart-unavailable")).toHaveCount(0)
})
