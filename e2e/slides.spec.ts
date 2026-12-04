import { expect, test, type Page } from "@playwright/test"

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test("slides render and the keyboard moves between them", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/slides")
  const slide = page.getByTestId("slide")
  const counter = page.getByTestId("slide-counter")
  await expect(counter).toHaveText("1 / 10")
  await expect(slide.getByRole("heading", { name: "An agent for your whole on-chain portfolio" })).toBeVisible()
  await expect(slide.getByText(/Hyperliquid testnet only/)).toBeVisible()

  await page.keyboard.press("ArrowRight")
  await expect(counter).toHaveText("2 / 10")
  await expect(slide.getByRole("heading", { name: "Basis hedges break silently" })).toBeVisible()
  await expect(page).toHaveURL(/\/slides#2$/)

  await page.keyboard.press(" ")
  await expect(counter).toHaveText("3 / 10")
  await page.keyboard.press("ArrowLeft")
  await expect(counter).toHaveText("2 / 10")

  await page.keyboard.press("End")
  await expect(counter).toHaveText("10 / 10")
  await expect(page).toHaveURL(/#10$/)
  await expect(slide.getByRole("link", { name: /Open the demo console/ })).toHaveAttribute("href", "/app?demo=1")
  await expect(slide.getByRole("link", { name: "Landing page" })).toHaveAttribute("href", "/")
  await page.keyboard.press("ArrowRight")
  await expect(counter).toHaveText("10 / 10")

  await page.keyboard.press("Home")
  await expect(counter).toHaveText("1 / 10")
  await page.getByRole("button", { name: "Next slide" }).click()
  await expect(counter).toHaveText("2 / 10")
  expect(await overflow(page)).toBeLessThanOrEqual(0)
})

test("a hash links to one slide", async ({ page }) => {
  await page.goto("/slides#6")
  const slide = page.getByTestId("slide")
  await expect(page.getByTestId("slide-counter")).toHaveText("6 / 10")
  await expect(slide.getByRole("heading", { name: /Security model|Caps, approval, testnet/ })).toBeVisible()
  const limits = slide.getByTestId("slides-limits")
  await expect(limits.getByText("Now: option B")).toBeVisible()
  await expect(limits.getByText(/Not built yet/)).toBeVisible()
  await expect(slide.getByText("$500 per order, $2,000 per day")).toBeVisible()

  await page.goto("/slides#7")
  await expect(page.getByTestId("slide-counter")).toHaveText("7 / 10")
  await expect(page.getByRole("link", { name: /0\.0\.11719294/ })).toHaveAttribute(
    "href",
    "https://hashscan.io/testnet/topic/0.0.11719294",
  )

  await page.goto("/slides#99")
  await expect(page.getByTestId("slide-counter")).toHaveText("1 / 10")
})

test("no slide claims mainnet, quantum or AI-proof security", async ({ page }) => {
  await page.goto("/slides#1")
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByTestId("slide-counter")).toHaveText(`${i} / 10`)
    const text = await page.getByTestId("slide").innerText()
    expect(text).not.toMatch(/quantum|AI-proof|on mainnet|mainnet trading/i)
    await page.keyboard.press("ArrowRight")
  }
})

test("every slide fits 390 wide without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/slides")
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByTestId("slide-counter")).toHaveText(`${i} / 10`)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
    await page.keyboard.press("ArrowRight")
  }
})
