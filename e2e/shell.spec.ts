import { expect, test, type Page } from "@playwright/test"

// Track B (v3): the app shell. Every /api route and the Hyperliquid info API are mocked or refused: nothing here
// reaches a chain, a wallet, Hedera, Polymarket or a news site. No key or real signature is used anywhere.
const json = (status: number, body: unknown) => ({ status, contentType: "application/json", body: JSON.stringify(body) })

const NEWS = {
  title: "Solana funding flips negative as SOL slides",
  url: "https://www.coindesk.com/markets/2026/12/05/solana-funding-flips",
  publishedAt: "2026-12-05T08:00:00.000Z",
  source: "coindesk",
  sourceName: "CoinDesk",
  summary: "Perp shorts are now paid.",
}
const MARKET = {
  id: "9",
  question: "Will BTC hit $120k in December?",
  slug: "btc-120k",
  url: "https://polymarket.com/event/btc-120k",
  outcomes: [
    { name: "Yes", price: 0.34 },
    { name: "No", price: 0.66 },
  ],
  volume24h: 500_000,
  endDate: "2026-12-31T17:00:00.000Z",
  underlying: "BTC",
}
const WALLET = "0x" + "ab".repeat(20)

async function mockApis(page: Page) {
  // Last registered wins: everything not mocked below answers 503, so no test leaves the page.
  await page.route("**/api/**", (route) => route.fulfill(json(503, { ok: false, error: "upstream_failed" })))
  await page.route("https://api.hyperliquid.xyz/**", (route) => route.abort())
  await page.route("**/api/news/feed**", (route) => route.fulfill(json(200, { ok: true, fetchedAt: 1, items: [NEWS] })))
  await page.route("**/api/polymarket/trending**", (route) => route.fulfill(json(200, { ok: true, fetchedAt: 1, markets: [MARKET] })))
}

test("the sidebar collapses to icons, keeps its links, and remembers it after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockApis(page)
  await page.goto("/app")
  const sidebar = page.getByTestId("sidebar")
  await expect(sidebar).toHaveAttribute("data-collapsed", "false")
  await page.getByTestId("sidebar-toggle").click()
  await expect(sidebar).toHaveAttribute("data-collapsed", "true")
  await expect.poll(async () => (await sidebar.boundingBox())!.width).toBeLessThan(80)
  // Icons keep their names for screen readers and tooltips.
  await expect(sidebar.getByRole("link", { name: "Portfolio" })).toBeVisible()
  await expect(sidebar.getByText("Portfolio", { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId("sidebar")).toHaveAttribute("data-collapsed", "true")
  await page.getByTestId("sidebar-toggle").click()
  await expect(page.getByTestId("sidebar")).toHaveAttribute("data-collapsed", "false")
})

test("wallet: no wallet says so; a signature that does not match is refused; demo mode stays", async ({ page }) => {
  await mockApis(page)
  await page.goto("/app")
  await expect(page.getByTestId("wallet-status")).toHaveText("Demo mode: chats stay in this browser.")
  await page.getByTestId("wallet-connect").click()
  await expect(page.getByTestId("wallet-status")).toContainText("No browser wallet found")

  // A fake injected wallet that returns a well-formed signature not made by the account it names.
  await page.addInitScript((address) => {
    const sig = "0x" + "11".repeat(32) + "22".repeat(32) + "1b"
    ;(window as unknown as { ethereum: unknown }).ethereum = {
      request: async ({ method }: { method: string }) => {
        if (method === "eth_requestAccounts") return [address]
        if (method === "personal_sign") return sig
        throw new Error(`unsupported ${method}`)
      },
    }
  }, WALLET)
  await page.reload()
  await page.getByTestId("wallet-connect").click()
  await expect(page.getByTestId("wallet-status")).not.toHaveText("Demo mode: chats stay in this browser.")
  await expect(page.getByTestId("wallet-session")).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem("midbook.wallet.v1"))).toBeNull()
})

test("a signed-in wallet has its own chats; signing out returns to the demo-mode chats", async ({ page }) => {
  await mockApis(page)
  const chat = (id: string, title: string) => ({ id, title, createdAt: 1, updatedAt: 1, messages: [] })
  await page.addInitScript(
    ({ wallet, demo, mine }) => {
      if (sessionStorage.getItem("seeded")) return
      sessionStorage.setItem("seeded", "1")
      localStorage.setItem("midbook.chats.v1", JSON.stringify([demo]))
      localStorage.setItem(`midbook.chats.v1:${wallet.toLowerCase()}`, JSON.stringify([mine]))
      localStorage.setItem("midbook.wallet.v1", JSON.stringify({ address: wallet, signedAt: 1 }))
    },
    { wallet: WALLET, demo: chat("demo1", "Demo-mode chat"), mine: chat("mine1", "My wallet chat") },
  )
  await page.goto("/app")
  await expect(page.getByTestId("wallet-address")).toHaveText("0xabab…abab")
  const history = page.getByTestId("chat-history")
  await expect(history).toContainText("My wallet chat")
  await expect(history).not.toContainText("Demo-mode chat")
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page.getByTestId("wallet-connect")).toBeVisible()
  await expect(history).toContainText("Demo-mode chat")
  await expect(history).not.toContainText("My wallet chat")
})

test("signals panel: + attaches a story to the chat, and a dragged market asks for the prediction hedge", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockApis(page)
  await page.goto("/app?demo=1")
  await expect(page).toHaveURL(/\/app\/c\//)
  await expect(page.getByTestId("tool-result-policy")).toBeVisible()

  await page.getByTestId("signals-toggle").click()
  const panel = page.getByTestId("signals-panel")
  await expect(panel.getByTestId("signal-news")).toContainText(NEWS.title)
  await panel.getByRole("button", { name: `Add to chat: ${NEWS.title}` }).click()
  await expect(page.getByTestId("signals-status")).toHaveText("Attached to this chat.")
  await expect(page.getByTestId("source-chip")).toContainText(NEWS.title)
  await panel.getByRole("button", { name: `Add to chat: ${NEWS.title}` }).click()
  await expect(page.getByTestId("signals-status")).toHaveText("Already attached to this chat.")

  await panel.getByTestId("signals-tab-polymarket").click()
  await expect(panel.getByTestId("signal-market")).toContainText("BTC · Yes 34%")
  await panel.getByTestId("signal-market").dragTo(page.getByTestId("chat-thread"))
  await expect(page.getByTestId("chat-thread")).toContainText('Hedge with a prediction market: "Will BTC hit $120k in December?" (Yes 34%)')
  await expect(page.getByTestId("chat-open-prediction")).toBeVisible()
})

test("Permissions tighten the chat's check: a lower order cap puts the demo fix over the caps", async ({ page }) => {
  await mockApis(page)
  await page.goto("/app/settings")
  const perm = page.getByTestId("permissions")
  await expect(perm).toContainText("Auto within caps")
  await page.getByTestId("perm-order").fill("100")
  // Above the server cap is pulled back to it on save.
  await page.getByTestId("perm-day").fill("99999")
  await page.getByTestId("perm-save").click()
  await expect(page.getByTestId("perm-saved")).toContainText("Saved")
  await expect(page.getByTestId("perm-day")).toHaveValue("2000")
  await page.reload()
  await expect(page.getByTestId("perm-order")).toHaveValue("100")

  await page.goto("/app?demo=1")
  // With every fix over the $100 cap, the most drifted group is the focus, and no fix is within the limits.
  await expect(page.getByTestId("tool-result-policy")).toHaveText(/ fix \(\$[\d,.]+\) is over the caps$/)
  await page.getByTestId("tool-card-policy").click()
  await expect(page.getByTestId("tool-card-policy")).toContainText("M6 caps: $100.00 per order, $2,000.00 per day")
})

test("the mascot above the chat turns happy when clicked", async ({ page }) => {
  await mockApis(page)
  await page.goto("/app")
  const button = page.getByTestId("mascot-button")
  await expect(button.getByTestId("mascot")).toHaveAttribute("data-state", "idle")
  await button.click()
  await expect(button.getByTestId("mascot")).toHaveAttribute("data-state", "happy")
  await expect(button.getByTestId("mascot")).toHaveAttribute("data-state", "idle", { timeout: 3000 })
})

test("390px: the signals panel and the Strategies modal fit without sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApis(page)
  await page.goto("/app")
  await page.getByTestId("signals-toggle-mobile").click()
  await expect(page.getByTestId("signal-news")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole("button", { name: "Close signals" }).click()
  await page.goto("/app/strategies")
  await page.getByTestId("strategy-item-prediction").click()
  await expect(page.getByTestId("strategy-steps")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
