import { expect, test, type Page } from "@playwright/test"

const quote = {
  underlying: "ETH",
  amountIn: "3",
  amountOutUsdc: "4676.173701",
  usdcPerUnit: 1558.724567,
  source: "Uniswap v3 QuoterV2",
  chain: "Ethereum",
  pool: "WETH/USDC 0.05%",
  quotedAt: "2026-12-04T07:30:00.000Z",
}

// Everything is mocked: no request reaches an Ethereum RPC.
async function mockQuote(page: Page, reply: { status: number; json: unknown }) {
  const urls: string[] = []
  await page.route("**/api/quote*", (route) => {
    urls.push(route.request().url())
    return route.fulfill({ status: reply.status, contentType: "application/json", body: JSON.stringify(reply.json) })
  })
  return urls
}

test("intent card shows a labelled quote block when the quote succeeds", async ({ page }) => {
  const urls = await mockQuote(page, { status: 200, json: { ok: true, quote } })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-ETH").click()
  const block = page.getByTestId("draft-quote-ETH")
  await expect(block).toContainText("Onchain hedge alternative: spot price check")
  await expect(page.getByTestId("draft-quote-text-ETH")).toContainText("Selling 3 ETH spot is about $4,676.17")
  const meta = page.getByTestId("draft-quote-meta-ETH")
  await expect(meta).toContainText("Uniswap v3 QuoterV2")
  await expect(meta).toContainText("Ethereum")
  await expect(meta).toContainText("not an offer to swap")
  await expect(meta).toContainText("Live Ethereum price, not from the demo marks")
  await expect(meta).toContainText(/\d{1,2}:\d{2}:\d{2}/)
  expect(urls[0]).toContain("underlying=ETH&amount=3")
  // The rest of the card still works.
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Intent stated")
})

test("a failed quote shows a plain message and the card still works", async ({ page }) => {
  await mockQuote(page, { status: 502, json: { ok: false, error: "rpc_failed" } })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-quote-text-SOL")).toContainText(/No Uniswap pool is configured|unavailable/)
  await page.getByTestId("draft-approve-SOL").click()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Approved")
})

test("an underlying without a pool says so", async ({ page }) => {
  await mockQuote(page, { status: 404, json: { ok: false, error: "no_pool" } })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-quote-text-SOL")).toHaveText("No Uniswap pool is configured for SOL, so there is no spot price check.")
  await expect(page.getByTestId("draft-quote-meta-SOL")).toHaveCount(0)
})

test("an RPC failure shows the unavailable message", async ({ page }) => {
  await mockQuote(page, { status: 502, json: { ok: false, error: "rpc_failed" } })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-ETH").click()
  await expect(page.getByTestId("draft-quote-text-ETH")).toHaveText("The Uniswap price check is unavailable right now. The intent is unaffected.")
})
