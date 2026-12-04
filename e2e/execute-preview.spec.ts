import { expect, test } from "@playwright/test"

// /api/execute-preview is mocked: nothing here reaches Hyperliquid.
const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]

for (const s of SIZES) {
  test(`intent card sizes at the live testnet price when the server reports it (${s.name})`, async ({ page }) => {
    await page.setViewportSize({ width: s.width, height: s.height })
    const urls: string[] = []
    await page.route("**/api/execute-preview**", (route) => {
      urls.push(route.request().url())
      return route.fulfill({ status: 200, json: { ok: true, mid: 64.93, size: 2.31 } })
    })
    await page.goto("/app?demo=1")
    await page.getByTestId("draft-btn-SOL").click()
    await expect(page.getByTestId("draft-price-SOL")).toHaveText(
      "Size at the live testnet price, $64.93 per SOL, the price an order would use.",
    )
    await expect(page.getByTestId("draft-size-SOL")).toHaveText("2.31 SOL")
    await expect(page.getByTestId("draft-summary-SOL")).toContainText("Sell 2.31 SOL perp")
    expect(urls.length).toBeGreaterThan(0)
    expect(new URL(urls[0]).searchParams.get("side")).toBe("sell")
    await page.screenshot({ path: `/workspace/midbook-final-shots/feedback-live-${s.name}.png`, fullPage: true })
  })
}

test("intent card falls back to the labelled demo price when the live price is unavailable", async ({ page }) => {
  await page.route("**/api/execute-preview**", (route) => route.fulfill({ status: 503, json: { ok: false, error: "market_unavailable" } }))
  await page.goto("/app?demo=1")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-price-SOL")).toContainText("Size at the demo price,")
  await expect(page.getByTestId("draft-price-SOL")).toContainText("The live testnet price is unavailable.")
  await page.screenshot({ path: "/workspace/midbook-final-shots/feedback-demo-1440.png", fullPage: true })
})
