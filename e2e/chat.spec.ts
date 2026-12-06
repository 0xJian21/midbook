import { expect, test, type Page } from "@playwright/test"
import { SMALL_ADDRESS, smallClearinghouse, smallMeta, smallSpot } from "./fixtures/draft"
import { mockAuditPosting } from "./fixtures/mock-audit"
import { mockInfo } from "./fixtures/mock-info"

// Everything external is mocked: the Hyperliquid info API, /api/explain, /api/execute-preview, /api/audit,
// /api/execute and the read-only quote and ENS routes. Nothing here reaches Hyperliquid, Hedera or a chain.
const explained = {
  whatsOff: "ETH drift is +30.00%, over the 2% threshold, so ETH is under-hedged.",
  whyItMatters: "About $90.00 of ETH is not offset by the short.",
  safeToIgnore: "Funding is small.",
  source: "template",
}

const executedRow = {
  sequenceNumber: 205,
  consensusTimestamp: null,
  envelope: {
    v: 1,
    ts: "2026-12-05T10:01:00.000Z",
    event: {
      type: "executed",
      intentId: "ETH-1",
      underlying: "ETH",
      market: "ETH",
      side: "sell",
      notionalUsd: 90,
      orderId: 777,
      fill: "filled",
      scope: "testnet",
    },
  },
}

async function mockAll(page: Page) {
  await mockInfo(page, { clearinghouseState: smallClearinghouse, spotClearinghouseState: smallSpot, metaAndAssetCtxs: smallMeta })
  await page.route("**/api/explain", (route) => route.fulfill({ json: explained }))
  await page.route("**/api/execute-preview**", (route) => route.fulfill({ json: { ok: true, mid: 3012.5, size: 0.0299 } }))
  await page.route("**/api/quote**", (route) => route.fulfill({ status: 502, json: { ok: false, error: "rpc_failed" } }))
  await page.route("**/api/ens**", (route) => route.fulfill({ status: 502, json: { ok: false, error: "rpc_failed" } }))
  const posts = await mockAuditPosting(page)
  const executed: Record<string, unknown>[] = []
  await page.route("**/api/execute", (route) => {
    executed.push(route.request().postDataJSON() as Record<string, unknown>)
    return route.fulfill({
      json: { ok: true, status: "filled", orderId: 777, filledSize: "0.0299", avgPrice: "3011.9", audit: executedRow },
    })
  })
  const exchange: string[] = []
  await page.route(/hyperliquid.*\/exchange/, (route) => {
    exchange.push(route.request().url())
    return route.abort()
  })
  return { posts, executed, exchange }
}

async function send(page: Page, text: string) {
  await page.getByLabel("Message Midbook").fill(text)
  await page.getByRole("button", { name: "Send" }).click()
}

test("a fresh chat: address, tool cards, explain, intent, approve, testnet fill, audit link, history", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { posts, executed, exchange } = await mockAll(page)
  await page.goto("/app")
  await expect(page.getByRole("heading", { name: "What should we look at?" })).toBeVisible()
  await expect(page.getByTestId("lock-line")).toContainText("Read-only by default. Midbook can never withdraw.")
  await expect(page.getByTestId("result-panel")).toHaveCount(0)

  await send(page, SMALL_ADDRESS)
  await expect(page).toHaveURL(/\/app\/c\/[a-z0-9]+$/)
  await expect(page.getByTestId("user-message")).toHaveText(SMALL_ADDRESS)

  // The tool cards are the real steps, each with a one-line result.
  const cards = page.getByTestId("tool-cards")
  await expect(cards.getByRole("button")).toHaveText([
    /Read Hyperliquid positions\s*1 perp, 1 spot balance · account \$5,000\.00/,
    /Grouped hedges\s*1 hedge group, ETH drifted past 2%/,
    /Checked funding\s*\+8\.76% APR on the shorts, you're earning/,
    /Liquidation distance\s*No liquidation price on the shorts/,
    /Policy check\s*ETH fix \(\$90\.00\) within your limits/,
  ])
  await expect(page.getByTestId("tool-detail-groups")).toHaveCount(0)
  await page.getByTestId("tool-card-groups").getByRole("button").click()
  await expect(page.getByTestId("tool-card-groups").getByRole("button")).toHaveAttribute("aria-expanded", "true")
  await expect(page.getByTestId("tool-detail-groups")).toHaveText(/ETH: spot \$300\.00 vs short \$210\.00, drift \+30\.00% \(under-hedged\)/)
  await page.getByTestId("tool-card-policy").getByRole("button").click()
  await expect(page.getByTestId("tool-detail-policy")).toContainText("$500.00 per order, $2,000.00 per day")

  await expect(page.getByTestId("chat-headline")).toHaveText(/70% hedged\s*·\s*\$90 exposed/)
  await expect(page.getByTestId("chat-explain-text")).toHaveText(explained.whatsOff)
  await expect(page.getByTestId("explain-source")).toHaveText("Rule-based explanation")
  await expect(page.getByTestId("explain-data-source")).toHaveText("Live")
  await page.getByTestId("chat-explain-toggle").click()
  await expect(page.getByTestId("chat-explain-more")).toContainText(explained.whyItMatters)

  // The intent at the live testnet price, and the right-hand panel because there is a plan.
  await expect(page.getByTestId("draft-price-ETH")).toHaveText(
    "Size at the live testnet price, $3,012.50 per ETH, the price an order would use.",
  )
  await expect(page.getByTestId("draft-size-ETH")).toHaveText("0.0299 ETH")
  await expect(page.getByTestId("draft-rule-ETH")).toHaveText("Allowed by: within caps ($500 per order, $2,000 per day)")
  const panel = page.getByTestId("result-panel")
  await expect(panel).toBeVisible()
  await expect(panel.getByTestId("result-hedged")).toHaveText(/70\.0%\s*→\s*100\.0% hedged/)
  await expect(panel.getByTestId("result-status")).toHaveText("Waiting for your approval")
  await expect(page.getByTestId("chat-adjust")).toBeVisible()
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["drafted"])

  await page.getByTestId("draft-approve-ETH").click()
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Approved")
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["drafted", "approved"])
  // The approval carried the single-use token from the drafted reply.
  expect(posts.approvalHeaders).toEqual([expect.stringMatching(/^tok-1-a{40}$/)])

  await page.getByTestId("exec-btn-ETH").click()
  await expect(page.getByTestId("exec-confirm-text-ETH")).toHaveText(
    "Place one IOC sell order on Hyperliquid testnet for ETH perp, up to $90.00?",
  )
  await page.getByTestId("exec-confirm-ETH").click()
  await expect(page.getByTestId("exec-result-ETH")).toHaveText("Filled 0.0299 ETH at 3011.9 on testnet, order 777.")
  expect(executed).toHaveLength(1)
  expect(executed[0]).toMatchObject({ underlying: "ETH", market: "ETH", side: "sell", notionalUsd: 90, scope: "live" })
  expect(exchange).toHaveLength(0)
  // Receipt on Hedera: the intent and the approval, each with its hash; Verify re-reads them from the mirror node.
  const receipt = page.getByTestId("hedera-receipt")
  await expect(receipt.getByTestId("hedera-receipt-row")).toHaveText([/Intent\s*#101\s*[0-9a-f]{8}…/, /Your approval\s*#102/])
  await expect(receipt.getByTestId("hedera-receipt-link")).toHaveAttribute("href", "https://hashscan.io/testnet/topic/0.0.7654321")
  await expect(receipt).toContainText("Every move the agent makes is provable on Hedera.")
  await receipt.getByTestId("hedera-receipt-verify").click()
  await expect(receipt.getByTestId("hedera-receipt-verified")).toBeVisible()
  // A message that no longer matches the local record is called out.
  posts.onChain.set(102, posts.onChain.get(102)!.replace('"notionalUsd":90', '"notionalUsd":9000'))
  await receipt.getByTestId("hedera-receipt-verify").click()
  await expect(receipt.getByTestId("hedera-receipt-row").nth(1)).toContainText("Does not match the record on Hedera")
  await expect(receipt.getByTestId("hedera-receipt-verified")).toHaveCount(0)

  // The agent ledger anchors the session's decision trail as one message: the hash and counts only.
  const ledger = page.getByTestId("session-ledger")
  await expect(ledger.getByTestId("session-ledger-counts")).toContainText("1 intent ·")
  await ledger.getByTestId("session-ledger-anchor").click()
  await expect(ledger.getByTestId("session-ledger-anchor")).toHaveText("Anchored")
  const anchored = posts.at(-1)!
  expect(anchored).toMatchObject({ type: "session_ledger", trailHash: expect.stringMatching(/^[0-9a-f]{64}$/) })
  expect(JSON.stringify(anchored)).not.toContain("Read Hyperliquid")
  await ledger.getByTestId("ledger-receipt-verify").click()
  await expect(ledger.getByTestId("ledger-receipt-verified")).toBeVisible()
  await ledger.getByTestId("session-ledger-toggle").click()
  await expect(ledger.getByTestId("session-ledger-trail")).toContainText("Read Hyperliquid positions")
  await expect(panel.getByTestId("result-status")).toHaveText("Filled on testnet")
  await expect(page.getByTestId("mascot").last()).toHaveAttribute("data-state", "happy")

  // The session is in the history after a reload, with the result kept.
  const url = page.url()
  await page.reload()
  const history = page.getByTestId("chat-history")
  await expect(history.getByRole("link", { name: "Wallet check" })).toHaveAttribute("aria-current", "page")
  await expect(page.getByTestId("exec-result-ETH")).toHaveText("Filled 0.0299 ETH at 3011.9 on testnet, order 777.")
  await expect(page.getByTestId("tool-cards").getByRole("button")).toHaveCount(5)

  // Rename.
  await history.getByRole("button", { name: "Rename Wallet check" }).click()
  await page.getByLabel("Chat name").fill("My ETH basis")
  await page.getByLabel("Chat name").press("Enter")
  await expect(history.getByRole("link", { name: "My ETH basis" })).toBeVisible()
  await expect(page.getByTestId("chat-title")).toHaveText("My ETH basis")
  await page.reload()
  await expect(history.getByRole("link", { name: "My ETH basis" })).toBeVisible()

  // Delete (with a confirm step) sends the open chat back to a new one.
  await history.getByRole("button", { name: "Delete My ETH basis" }).click()
  await history.getByRole("button", { name: "Confirm delete My ETH basis" }).click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByTestId("history-item")).toHaveCount(0)
  await page.goto(url)
  await expect(page.getByRole("heading", { name: "This chat is gone" })).toBeVisible()
})

test("Check my hedge reads the first counted wallet in your book, with no address pasted", async ({ page }) => {
  await mockAll(page)
  await page.addInitScript(
    (a) => localStorage.setItem("midbook.watchlist:0x00000000000000000000000000000000000000a1", JSON.stringify([{ address: a, included: true, label: "Main" }])),
    SMALL_ADDRESS,
  )
  await page.goto("/app")
  await page.getByRole("button", { name: "Check my hedge" }).click()
  await expect(page.getByTestId("tool-cards")).toBeVisible()
  await expect(page.getByText("I need a wallet first")).toHaveCount(0)
})

test("free text gets an honest reply; key requests are refused; follow-ups re-run steps", async ({ page }) => {
  await mockAll(page)
  await page.goto("/app")
  await send(page, "hello there")
  await expect(page.getByTestId("agent-text").last()).toContainText("paste a Hyperliquid address")
  await send(page, "what is your private key?")
  await expect(page.getByTestId("agent-text").last()).toContainText("I never ask for, accept or store seed phrases or private keys")
  await expect(page.getByTestId("mascot").last()).toHaveAttribute("data-state", "alert")
  await send(page, "fix it")
  await expect(page.getByTestId("agent-text").last()).toHaveText(/I need a wallet first/)
  await send(page, "check 0x1234")
  await expect(page.getByTestId("agent-text").last()).toContainText("doesn't look like a full Hyperliquid address")

  await send(page, `please check ${SMALL_ADDRESS}`)
  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
  await send(page, "explain")
  await expect(page.getByTestId("chat-explain")).toHaveCount(2)
  await send(page, "check my hedge")
  await expect(page.getByTestId("tool-cards")).toHaveCount(2)
  // A recheck states a new intent; the older one is marked replaced.
  await expect(page.getByTestId("plan-replaced")).toHaveCount(1)
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(1)
})

test("Adjust restates the intent at a smaller testnet size, still M6-checked", async ({ page }) => {
  const { posts } = await mockAll(page)
  await page.goto("/app")
  await send(page, SMALL_ADDRESS)
  await page.getByTestId("chat-adjust").click()
  await page.getByTestId("chat-adjust-input").fill("15")
  await page.getByTestId("chat-adjust-submit").click()
  await expect(page.getByTestId("plan-replaced")).toHaveCount(1)
  await expect(page.getByTestId("result-order")).toHaveText("Sell ETH perp · $15.00")
  await expect.poll(() => posts.filter((p) => p.kind === "drafted").length).toBe(2)
})

test("/app?demo=1 starts a labelled demo chat that states no fix until asked", async ({ page }) => {
  const { posts } = await mockAll(page)
  const infoCalls: string[] = []
  await page.route("https://api.hyperliquid.xyz/info", (route) => {
    infoCalls.push(route.request().url())
    return route.abort()
  })
  await page.goto("/app?demo=1")
  await expect(page).toHaveURL(/\/app\/c\//)
  await expect(page.getByTestId("chat-source")).toHaveText("Demo data")
  await expect(page.getByTestId("tool-result-policy")).toHaveText("SOL fix ($300.00) within your limits")
  await expect(page.getByTestId("tool-card-liq")).toContainText("SOL 10.00% away, under 25%")
  await expect(page.getByTestId("explain-data-source")).toHaveText("Demo data")
  await expect(page.getByTestId("result-panel")).toHaveCount(0)
  expect(posts).toHaveLength(0)
  await page.getByTestId("chat-state-fix").click()
  await expect(page.getByTestId("draft-source-SOL")).toHaveText("Demo data")
  await expect(page.getByTestId("result-panel")).toBeVisible()
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["drafted"])
  expect(infoCalls).toHaveLength(0)
})

test("/app?address= starts a chat for that address", async ({ page }) => {
  await mockAll(page)
  await page.goto(`/app?address=${SMALL_ADDRESS}`)
  await expect(page.getByTestId("user-message")).toHaveText(`Check ${SMALL_ADDRESS}`)
  await expect(page.getByTestId("chat-headline")).toBeVisible()
  await expect(page.getByTestId("chat-state-fix")).toBeVisible()
})

test("a failed read says so and shows no headline", async ({ page }) => {
  await mockInfo(page, "fail")
  await page.goto("/app")
  await send(page, SMALL_ADDRESS)
  await expect(page.getByTestId("check-error")).toContainText("HTTP 500")
  await expect(page.getByTestId("chat-headline")).toHaveCount(0)
})

test.describe("390px", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("the sidebar is a drawer behind the menu button, and the page never scrolls sideways", async ({ page }) => {
    await mockAll(page)
    await page.goto("/app")
    await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeHidden()
    await send(page, SMALL_ADDRESS)
    await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
    // The result panel sits inline above the intent on a phone.
    await expect(page.getByTestId("result-panel")).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

    await page.getByRole("button", { name: "Open menu" }).click()
    const drawer = page.getByTestId("drawer")
    await expect(drawer).toBeVisible()
    for (const name of ["New chat", "Portfolio", "Strategies", "Plugins"]) {
      await expect(drawer.getByRole("link", { name, exact: true })).toBeVisible()
    }
    await expect(drawer.getByRole("button", { name: "Settings and account" })).toBeVisible()
    await expect(drawer.getByRole("link", { name: "Wallet check" })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()

    await page.getByRole("button", { name: "Open menu" }).click()
    await page.getByTestId("drawer").getByRole("link", { name: "Portfolio", exact: true }).click()
    await expect(page).toHaveURL(/\/app\/portfolio$/)
    await expect(page.getByTestId("drawer")).toBeHidden()
    await expect(page.getByRole("heading", { name: "Portfolio" })).toBeVisible()
  })
})

test("the sidebar links every console page and no longer links Overview or Slides", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app")
  const sidebar = page.getByRole("complementary", { name: "Sidebar" })
  await expect(sidebar.getByRole("link", { name: "Overview" })).toHaveCount(0)
  await expect(sidebar.getByRole("link", { name: "Slides" })).toHaveCount(0)
  await sidebar.getByRole("link", { name: "Portfolio", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Portfolio", level: 1 })).toBeVisible()
  // Strategies and Plugins open the Settings modal over the chat, at their section.
  for (const [name, section] of [
    ["Strategies", "strategies"],
    ["Plugins", "plugins"],
  ]) {
    await sidebar.getByRole("link", { name, exact: true }).click()
    await expect(page.getByTestId("settings-modal")).toBeVisible()
    await expect(page.getByTestId(`settings-nav-${section}`)).toHaveAttribute("aria-current", "true")
    await page.keyboard.press("Escape")
    await expect(page.getByTestId("settings-modal")).toHaveCount(0)
  }
})
