import { expect, test, type Page } from "@playwright/test"
import { mockAuditPosting } from "./fixtures/mock-audit"
import { mockInfo } from "./fixtures/mock-info"

// Everything external is mocked: /api/polymarket/trending, the Hyperliquid info API (allMids), /api/explain,
// /api/execute-preview, /api/audit and /api/execute. Nothing reaches Polymarket, Hyperliquid or Hedera.
const sol = (id: string, question: string, yes: number) => ({
  id,
  question,
  slug: `sol-${id}`,
  url: `https://polymarket.com/event/sol-${id}`,
  outcomes: [
    { name: "Yes", price: yes },
    { name: "No", price: Number((1 - yes).toFixed(4)) },
  ],
  volume24h: 50_000,
  endDate: "2027-01-01T05:00:00.000Z",
  underlying: "SOL",
})

const trending = {
  ok: true,
  fetchedAt: 1,
  markets: [sol("1", "Will Solana reach $120 in December?", 0.2), sol("2", "Will Solana dip to $50 by December 31, 2026?", 0.3)],
}

async function mockAll(page: Page) {
  // The agent is not set up here: the rule-based chat answers (and the shared dev server's chat limit is never hit).
  await page.route("**/api/chat", (route) => route.fulfill({ status: 503, json: { ok: false, error: "not_configured" } }))
  const trendingCalls: string[] = []
  await page.route("**/api/polymarket/trending**", (route) => {
    trendingCalls.push(route.request().url())
    return route.fulfill({ json: trending })
  })
  await mockInfo(page, { allMids: { SOL: "100", ETH: "3000", BTC: "90000", HYPE: "50" } })
  await page.route("**/api/explain", (route) =>
    route.fulfill({ json: { whatsOff: "SOL drift is +2.91%.", whyItMatters: "x", safeToIgnore: "", source: "template" } }),
  )
  await page.route("**/api/execute-preview**", (route) => route.fulfill({ json: { ok: true, mid: 100.5, size: 0.99 } }))
  await page.route("**/api/quote**", (route) => route.fulfill({ status: 502, json: { ok: false, error: "rpc_failed" } }))
  const posts = await mockAuditPosting(page)
  const executed: Record<string, unknown>[] = []
  await page.route("**/api/execute", (route) => {
    executed.push(route.request().postDataJSON() as Record<string, unknown>)
    return route.fulfill({ json: { ok: true, status: "filled", orderId: 4242, filledSize: "0.99", avgPrice: "100.4" } })
  })
  const exchange: string[] = []
  await page.route(/hyperliquid.*\/exchange/, (route) => {
    exchange.push(route.request().url())
    return route.abort()
  })
  return { posts, executed, exchange, trendingCalls }
}

async function openFromDemoChat(page: Page) {
  await page.goto("/app?demo=1")
  await expect(page).toHaveURL(/\/app\/c\//)
  await expect(page.getByTestId("chat-explain-text")).toBeVisible()
  await page.getByLabel("Message Midbook").fill("hedge with a prediction market")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByTestId("agent-text").last()).toContainText("perp + prediction-market hedge for the demo portfolio")
  // The calculator opens inline in the chat (v4): the standalone page is gone.
  await expect(page.getByTestId("chat-calculator")).toBeVisible()
}

async function openInChat(page: Page) {
  await page.goto("/app")
  await page.getByLabel("Message Midbook").fill("hedge with a prediction market")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByTestId("chat-calculator")).toBeVisible()
}

test("chat opens the template: chart, stats, preview-only Polymarket leg, perp leg approved and executed on testnet", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { posts, executed, exchange, trendingCalls } = await mockAll(page)
  await openFromDemoChat(page)

  const t = page.getByTestId("prediction-hedge")
  await expect(t.getByTestId("ph-context")).toContainText("Pre-filled from the demo portfolio")
  // The demo's focus group is SOL; the entry is the (mocked) live Hyperliquid mark.
  await expect(t.getByTestId("ph-underlying")).toHaveValue("SOL")
  await expect(t.getByTestId("ph-entry")).toContainText("Entry $100.00 (the live Hyperliquid mark)")
  // The chat trends step (Track 4) also calls the endpoint; the template asks for its one underlying.
  expect(trendingCalls.some((u) => u.endsWith("underlyings=SOL"))).toBe(true)
  // The $120 rally market comes first for a short; YES pays on the rise; stake 5% of $100.
  await expect(t.getByTestId("ph-market")).toHaveValue("1")
  await expect(t.getByRole("group", { name: "Outcome" }).getByRole("button", { name: /Yes/ })).toHaveAttribute("aria-pressed", "true")
  await expect(t.getByTestId("ph-stake")).toHaveValue("5")

  // Chart and stats. Short 1 SOL at $100 + $5 YES at 20¢ (25 shares): -$25 just below $120, $0 just above.
  await expect(t.getByTestId("payoff-chart").locator("svg.recharts-surface")).toBeVisible()
  await expect(t.getByTestId("payoff-chart").locator(".recharts-line")).toHaveCount(3)
  await expect(t.getByTestId("ph-stat-maxloss")).toContainText("−$25.00")
  await expect(t.getByTestId("ph-stat-breakevens")).toContainText("$95.00")
  await expect(t.getByTestId("ph-stat-threshold")).toContainText("−$25.00 → +$0.00")
  await expect(t.getByTestId("ph-stat-drift")).toContainText("Covered")
  // The profit zone is shaded: the band of prices where the pair makes money.
  await expect(t.getByTestId("payoff-chart")).toHaveAttribute("data-zones", /^[1-9]/)
  await expect(t.getByTestId("payoff-chart")).toContainText("Profit zone:")
  await expect(t.getByTestId("ph-explain")).toContainText("which pays $25.00 if SOL ends above $120")

  // The Polymarket leg: preview badge, market link, no approve or execute.
  const poly = t.getByTestId("ph-poly-leg")
  await expect(poly.getByTestId("ph-poly-badge")).toHaveText("Manual for now, in-app soon")
  await expect(poly.getByTestId("ph-poly-link")).toHaveAttribute("href", "https://polymarket.com/event/sol-1")
  await expect(poly.getByRole("button")).toHaveCount(0)
  await expect(t.getByTestId("ph-only-hl")).toHaveText(/The Hyperliquid perp leg executes on Hyperliquid testnet. The Polymarket leg is manual for now/)

  // A stake over the cap is clamped to $500.
  await t.getByTestId("ph-stake").fill("900")
  await expect(t.getByTestId("ph-stake-clamped")).toContainText("Clamped to $500.00")
  await t.getByTestId("ph-stake").blur()
  await expect(t.getByTestId("ph-stake")).toHaveValue("500")
  await t.getByTestId("ph-stake").fill("5")

  // The perp leg: a normal intent, M6-checked, approved with the single-use token, executed on testnet (mocked).
  const perp = t.getByTestId("ph-perp-leg")
  await perp.getByTestId("ph-state-perp").click()
  await expect(perp.getByTestId("ph-perp-status")).toHaveText("Intent stated")
  await expect(perp.getByTestId("ph-perp-summary")).toHaveText("Sell 0.99 SOL perp to open a short, about $100.00.")
  await expect(perp.getByTestId("ph-perp-price")).toHaveText("Size at the live testnet price, $100.50 per SOL, the price an order would use.")
  await expect(perp.getByTestId("ph-perp-rule")).toHaveText("Allowed by: within caps ($500 per order, $2,000 per day)")
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["drafted"])
  // The legs are locked while an intent is stated.
  await expect(t.getByTestId("ph-notional")).toBeDisabled()

  await perp.getByTestId("draft-approve-SOL").click()
  await expect(perp.getByTestId("ph-perp-status")).toHaveText("Approved")
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["drafted", "approved"])
  expect(posts.approvalHeaders).toEqual([expect.stringMatching(/^tok-1-a{40}$/)])
  expect(posts[0]).toMatchObject({ underlying: "SOL", market: "SOL", side: "sell", notionalUsd: 100, scope: "demo" })

  await perp.getByTestId("exec-btn-SOL").click()
  await expect(perp.getByTestId("exec-confirm-text-SOL")).toHaveText("Place one IOC sell order on Hyperliquid testnet for SOL perp, up to $100.00?")
  await perp.getByTestId("exec-confirm-SOL").click()
  await expect(perp.getByTestId("exec-result-SOL")).toHaveText("Filled 0.99 SOL at 100.4 on testnet, order 4242.")
  expect(executed).toHaveLength(1)
  expect(executed[0]).toMatchObject({ underlying: "SOL", market: "SOL", side: "sell", notionalUsd: 100, scope: "demo" })
  expect(exchange).toHaveLength(0)
})

test("a long leg is chart-only, an over-cap perp leg is denied, and a failed market list says so", async ({ page }) => {
  await mockAll(page)
  // From the Strategies modal: pick the template, then open its page.
  await page.goto("/app/strategies")
  await expect(page.getByTestId("strategy-basis")).toBeVisible()
  await page.getByTestId("strategy-item-prediction").click()
  await expect(page.getByTestId("strategy-prediction").locator("[data-approval=true]")).toContainText("You approve")
  await page.getByTestId("strategy-use-prediction").click()
  // "Run in chat" starts the chat with the strategy's question.
  await expect(page.getByTestId("user-message").first()).toContainText("Hedge a BTC perp with a prediction market.")
  const t = page.getByTestId("prediction-hedge")
  await expect(t.getByTestId("ph-context")).toContainText("Pick the legs below")
  await t.getByTestId("ph-underlying").selectOption("SOL")
  await expect(t.getByTestId("ph-poly-question")).toBeVisible()

  await t.getByRole("group", { name: "Perp side" }).getByRole("button", { name: "Long" }).click()
  // A long wants the outcome that pays on a fall: the $50 dip market first, YES.
  await expect(t.getByTestId("ph-market")).toHaveValue("2")
  await expect(t.getByTestId("ph-perp-leg")).toContainText("A long leg is chart-only here")
  await expect(t.getByTestId("ph-state-perp")).toBeDisabled()

  await t.getByRole("group", { name: "Perp side" }).getByRole("button", { name: "Short" }).click()
  await t.getByTestId("ph-notional").fill("900")
  await t.getByTestId("ph-state-perp").click()
  await expect(t.getByTestId("ph-perp-status")).toHaveText("Denied")
  await expect(t.getByTestId("ph-perp-rule")).toContainText("Over the per-order cap of $500.00")
  await expect(t.getByTestId("ph-perp-leg").getByRole("button", { name: "Approve" })).toHaveCount(0)

  await page.unroute("**/api/polymarket/trending**")
  await page.route("**/api/polymarket/trending**", (route) => route.fulfill({ status: 502, json: { ok: false, error: "upstream_failed" } }))
  await t.getByTestId("ph-start-over").click()
  await t.getByTestId("ph-underlying").selectOption("ETH")
  await expect(t.getByTestId("ph-markets-error")).toBeVisible()
})

test("390: the template fits with no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockAll(page)
  await openFromDemoChat(page)
  await expect(page.getByTestId("payoff-chart").locator("svg.recharts-surface")).toBeVisible()
  await expect(page.getByTestId("ph-poly-badge")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  // "Show me" plays the legs and lights the profit band.
  await page.getByTestId("hedge-show-me").click()
  await expect(page.getByTestId("hedge-show-me-dialog")).toHaveAttribute("data-step", "3")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("market view: BTC first, Long and Short, live odds cards pick the question, one line says when the hedge pays", async ({ page }) => {
  await mockAll(page)
  const btc = (id: string, question: string, yes: number) => ({ ...sol(id, question, yes), slug: `btc-${id}`, url: `https://polymarket.com/event/btc-${id}`, underlying: "BTC" })
  await page.route("**/api/polymarket/trending**", (route) =>
    route.fulfill({
      json: { ok: true, fetchedAt: 1, markets: [btc("7", "Will Bitcoin dip to $80,000 by December 31, 2026?", 0.4), btc("8", "Will Bitcoin dip to $70,000 by December 31, 2026?", 0.2)] },
    }),
  )
  await openInChat(page)
  const v = page.getByTestId("pm-view")
  await expect(v.getByTestId("pm-coin-BTC")).toHaveAttribute("aria-pressed", "true")
  await expect(v.getByTestId("pm-price")).toContainText("$90,000")
  await expect(v.getByTestId("pm-odds")).toHaveCount(2)
  await expect(v.getByTestId("pm-odds").first()).toContainText("Yes 40¢")
  await expect(v.getByTestId("pm-answer")).toContainText("Short BTC plus NO. The hedge pays if BTC ends above $80,000")
  await v.getByTestId("pm-odds").nth(1).click()
  await expect(page.getByTestId("ph-market")).toHaveValue("8")
  await expect(v.getByTestId("pm-answer")).toContainText("ends above $70,000")
  await v.getByTestId("pm-long").click()
  await expect(v.getByTestId("pm-long")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByTestId("ph-perp-leg")).toContainText("chart-only")
  await v.getByTestId("pm-coin-SOL").click()
  await expect(page.getByTestId("ph-underlying")).toHaveValue("SOL")
})
