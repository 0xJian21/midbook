import { expect, test, type Page } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, NOW, ONE, perUser } from "./fixtures/snapshot"

test.use({ timezoneId: "UTC", locale: "en-US" })
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW))
})

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true })
const INFO = "https://api.hyperliquid.xyz/info"

test("30D pages past the first 2000 fills, and All uses userFillsByTime and is no narrower", async ({ page }) => {
  const DEEP = "0x7777777777777777777777777777777777777777"
  // 2500 fills of $0.01 between Dec 2 and Dec 29; the mock returns the earliest 2000 per call, so the last
  // 500 only arrive on a second page.
  const start = Date.parse("2026-12-02T00:00:00Z")
  const fills = Array.from({ length: 2500 }, (_, i) => ({ time: start + i * 960_000, coin: "ETH", fee: "0.01", feeToken: "USDC", tid: i }))
  await mockInfo(page, defaults, { [DEEP]: { ...perUser[ONE], userFunding: [], userFills: [], userFillsByTime: fills } })
  const bodies: { type: string }[] = []
  await page.route(INFO, (route) => {
    bodies.push(route.request().postDataJSON())
    return route.fallback()
  })
  await page.goto(`/app/portfolio?address=${DEEP}`)
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$25.00")
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  await button(page, "All").click()
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$25.00")
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  expect(bodies.map((b) => b.type)).not.toContain("userFills")
  expect(bodies.filter((b) => b.type === "userFillsByTime").length).toBeGreaterThan(2)
})
