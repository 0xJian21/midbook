import { expect, test, type Page } from "@playwright/test"
import { SMALL_ADDRESS, smallClearinghouse, smallMeta, smallSpot } from "./fixtures/draft"
import { mockAuditPosting } from "./fixtures/mock-audit"
import { mockInfo } from "./fixtures/mock-info"

// Track 4: Polymarket trends turned into preview-only suggestions. /api/polymarket/trending and the Hyperliquid
// info API are mocked: nothing here reaches Polymarket, Hyperliquid, Hedera or a chain. Nothing can execute.
const market = (id: string, question: string, yes: number, volume24h: number, underlying = "ETH") => ({
  id,
  question,
  slug: `m-${id}`,
  url: `https://polymarket.com/event/m-${id}`,
  outcomes: [
    { name: "Yes", price: yes },
    { name: "No", price: Number((1 - yes).toFixed(4)) },
  ],
  volume24h,
  endDate: "2026-12-31T17:00:00.000Z",
  underlying,
})
const DIP = market("101", "Will Ethereum dip to $2,500 by December 31, 2026?", 0.22, 250_000)
const UPDOWN = market("102", "Ethereum Up or Down on December 5?", 0.55, 90_000)
const SOL_DIP = market("201", "Will Solana dip to $80 by December 31, 2026?", 0.3, 40_000, "SOL")

const json = (status: number, body: unknown) => ({ status, contentType: "application/json", body: JSON.stringify(body) })

async function mockTrending(page: Page, reply: { status: number; body: unknown }) {
  const asked: string[] = []
  await page.route("**/api/polymarket/trending**", (route) => {
    const u = new URL(route.request().url()).searchParams.get("underlyings") ?? ""
    // The signals feed on the chat home asks for every underlying; only the chat's own reads are counted.
    if (u !== "ETH,BTC,SOL,HYPE") asked.push(u)
    return route.fulfill(json(reply.status, reply.body))
  })
  return asked
}

async function mockChat(page: Page) {
  await mockInfo(page, { clearinghouseState: smallClearinghouse, spotClearinghouseState: smallSpot, metaAndAssetCtxs: smallMeta })
  await page.route("**/api/explain", (route) => route.fulfill({ status: 503, body: "{}" }))
  await page.route("**/api/execute-preview**", (route) => route.fulfill({ json: { ok: true, mid: 3012.5, size: 0.0299 } }))
  await page.route("**/api/quote**", (route) => route.fulfill({ status: 502, json: { ok: false, error: "rpc_failed" } }))
  await page.route("**/api/ens**", (route) => route.fulfill({ status: 502, json: { ok: false, error: "rpc_failed" } }))
  await mockAuditPosting(page)
  const executed: string[] = []
  await page.route("**/api/execute", (route) => {
    executed.push(route.request().url())
    return route.abort()
  })
  return { executed }
}

async function send(page: Page, text: string) {
  await page.getByLabel("Message Midbook").fill(text)
  await page.getByRole("button", { name: "Send" }).click()
}

test("an address check ends with Polymarket trends and a preview-only suggestion, kept after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { executed } = await mockChat(page)
  const asked = await mockTrending(page, { status: 200, body: { ok: true, markets: [DIP, UPDOWN], fetchedAt: 1 } })
  await page.goto("/app")
  await send(page, SMALL_ADDRESS)

  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
  const trends = page.getByTestId("trends")
  await expect(trends.getByTestId("tool-result-polymarket")).toHaveText("2 markets for ETH")
  expect(asked).toEqual(["ETH"])
  await trends.getByTestId("tool-card-polymarket").getByRole("button").click()
  await expect(trends.getByTestId("tool-detail-polymarket")).toContainText("ETH · Will Ethereum dip to $2,500 by December 31, 2026? · Yes 22%")

  // Net long 0.03 ETH ($90): the YES leg of the dip market pays on a fall. Stake 5% of $90, rounded: $5.
  const card = page.getByTestId("suggestion-card")
  await expect(card).toHaveCount(1)
  await expect(card.getByTestId("suggestion-text")).toHaveText(
    "You're net long 0.03 ETH (0.1 spot, 0.07 perp short); 'Will Ethereum dip to $2,500 by December 31, 2026?' is at 22% YES. A YES leg would pay if ETH falls below $2,500, against your long.",
  )
  const link = card.getByTestId("suggestion-market-link")
  await expect(link).toHaveAttribute("href", "https://polymarket.com/event/m-101")
  await expect(link).toHaveAttribute("target", "_blank")
  await expect(link).toHaveAttribute("rel", /noopener/)
  await expect(card.getByTestId("suggestion-price")).toHaveText("YES 22¢")
  await expect(card.getByTestId("suggestion-stake")).toHaveText("$5")
  await expect(card.getByTestId("suggestion-payout")).toHaveText("$22.73")
  await expect(card.getByTestId("suggestion-preview-badge")).toHaveText("Preview · not executable")
  await expect(card.getByTestId("suggestion-intent")).toContainText("executable false")
  // No approve or execute control anywhere in the Polymarket turn.
  await expect(trends.getByRole("button", { name: /approve|execute|place|buy/i })).toHaveCount(0)
  await expect(card.getByRole("button")).toHaveCount(0)

  await card.getByText("Why preview only?").click()
  await expect(card.getByTestId("suggestion-why")).toContainText("Polymarket runs on mainnet only and has no testnet")

  // The market with no price direction is a compact related row, with no leg.
  await expect(page.getByTestId("suggestion-related-item")).toHaveCount(1)
  await expect(page.getByTestId("suggestion-related")).toContainText("Ethereum Up or Down on December 5?")

  await page.reload()
  await expect(page.getByTestId("suggestion-card")).toHaveCount(1)
  await expect(page.getByTestId("suggestion-preview-badge")).toHaveText("Preview · not executable")
  expect(asked).toHaveLength(1)
  expect(executed).toHaveLength(0)
})

test("asking for trends with no portfolio: the demo positions, labelled, against live markets", async ({ page }) => {
  await mockChat(page)
  const asked = await mockTrending(page, { status: 200, body: { ok: true, markets: [DIP, SOL_DIP], fetchedAt: 1 } })
  await page.goto("/app")
  await send(page, "What's trending on Polymarket?")
  await expect(page.getByTestId("agent-text")).toContainText("matched Polymarket trends against the demo portfolio")
  await expect(page.getByTestId("tool-result-polymarket")).toHaveText("2 markets for ETH and SOL")
  expect(asked).toEqual(["ETH,SOL,HYPE"])
  await expect(page.getByTestId("trends-intro")).toContainText("Demo positions, live Polymarket prices.")
  await expect(page.getByTestId("suggestion-card")).toHaveCount(2)
  await expect(page.getByTestId("suggestion-preview-badge")).toHaveText(["Preview · not executable", "Preview · not executable"])
  // Typing it works too, in the same chat.
  await send(page, "polymarket")
  await expect(page.getByTestId("trends")).toHaveCount(2)
})

test("a failed trends read says so honestly and shows no markets", async ({ page }) => {
  await mockChat(page)
  await mockTrending(page, { status: 502, body: { ok: false, error: "upstream_failed" } })
  await page.goto("/app")
  await send(page, SMALL_ADDRESS)
  await expect(page.getByTestId("tool-result-polymarket")).toHaveText("Failed")
  await expect(page.getByTestId("trends-error")).toContainText("I couldn't read Polymarket trends: Polymarket's public API did not answer")
  await expect(page.getByTestId("suggestion-card")).toHaveCount(0)
  await expect(page.getByTestId("suggestion-related")).toHaveCount(0)
  // The hedge flow above it is unaffected.
  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
})

test("the Polymarket plugin card is read-only, preview only, and its Test names the top market", async ({ page }) => {
  await mockTrending(page, { status: 200, body: { ok: true, markets: [UPDOWN, DIP], fetchedAt: 1 } })
  await page.goto("/app/plugins?c=polymarket")
  const card = page.getByTestId("plugin-card-polymarket")
  await expect(page.getByTestId("plugin-status-polymarket")).toHaveText("Read-only")
  await expect(card).toContainText("Preview only — no execution")
  await page.getByTestId("plugin-test-polymarket").click()
  await expect(page.getByTestId("plugin-result-polymarket")).toHaveText("Passed: Top: 'Will Ethereum dip to $2,500 by December 31, 2026?' 22% YES")
})

test("the Polymarket plugin Test fails honestly", async ({ page }) => {
  await mockTrending(page, { status: 429, body: { ok: false, error: "rate_limited" } })
  await page.goto("/app/plugins?c=polymarket")
  await page.getByTestId("plugin-test-polymarket").click()
  await expect(page.getByTestId("plugin-result-polymarket")).toHaveText("Failed: Trends read failed: too many requests, try again in a minute")
})

test.describe("390px", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("suggestion cards fit a phone with no sideways scroll", async ({ page }) => {
    await mockChat(page)
    await mockTrending(page, { status: 200, body: { ok: true, markets: [DIP, UPDOWN], fetchedAt: 1 } })
    await page.goto("/app")
    await send(page, SMALL_ADDRESS)
    await expect(page.getByTestId("suggestion-card")).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})
