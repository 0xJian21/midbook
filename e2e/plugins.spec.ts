import { expect, test, type Page } from "@playwright/test"

// Everything is mocked: no request reaches Hyperliquid, an Ethereum RPC or Hedera.
const cap = (kind: string, label: string, status: string) => ({ kind, label, status })
const connector = (id: string, name: string, status: string, capabilities: ReturnType<typeof cap>[]) => ({
  id,
  name,
  summary: `${name} summary`,
  note: `${name} note`,
  status,
  capabilities,
})
const CONNECTORS = {
  offline: false,
  connectors: [
    connector("hyperliquid", "Hyperliquid", "live", [cap("read", "Read", "live"), cap("execute", "Execute testnet", "testnet")]),
    connector("uniswap", "Uniswap v3", "read_only", [cap("quote", "Quote", "read_only")]),
    connector("ens", "ENS", "read_only", [cap("resolve", "Resolve", "read_only")]),
    connector("hedera", "Hedera HCS", "live", [cap("read", "Read log", "live"), cap("audit", "Post audit", "not_configured")]),
    connector("mcp", "MCP server", "read_only", [cap("tools", "Read tools", "read_only")]),
    connector("x402", "x402 paywall", "read_only", [cap("paywall", "402 challenge", "read_only")]),
    connector("telegram", "Telegram bot", "configured", [cap("alerts", "Alerts", "configured")]),
    connector("openrouter", "OpenRouter LLM", "not_configured", [cap("explain", "Explain", "not_configured")]),
    connector("polymarket", "Polymarket", "read_only", [cap("read", "Read trends", "read_only")]),
    connector("news", "News", "read_only", [cap("read", "Read RSS", "live")]),
  ],
}

const json = (status: number, body: unknown) => ({ status, contentType: "application/json", body: JSON.stringify(body) })

async function mockConnectors(page: Page) {
  await page.route("**/api/connectors", (route) => route.fulfill(json(200, CONNECTORS)))
}

test("the modal lists each connector's status from /api/connectors, with details and setup for the picked one", async ({ page }) => {
  await mockConnectors(page)
  await page.goto("/app/plugins")
  const modal = page.getByTestId("plugins-modal")
  await expect(modal.getByRole("heading", { name: "Plugins" })).toBeVisible()
  await expect(page.getByTestId("plugin-status-hyperliquid")).toHaveText("Live")
  await expect(page.getByTestId("plugin-status-uniswap")).toHaveText("Read-only")
  await expect(page.getByTestId("plugin-status-telegram")).toHaveText("Configured")
  await expect(page.getByTestId("plugin-status-openrouter")).toHaveText("Not configured")
  await expect(page.getByTestId("plugin-status-polymarket")).toHaveText("Read-only")
  await expect(page.getByTestId("plugin-status-news")).toHaveText("Read-only")
  // The first connector is open by default, with How to connect and a sample config (no values).
  await expect(page.getByTestId("plugin-card-hyperliquid")).toContainText("Execute testnet")
  await expect(page.getByTestId("plugin-card-hyperliquid")).toContainText("How to connect")
  await expect(page.getByTestId("plugin-config-hyperliquid")).toContainText("server env only (see .env.example)")
  // Config-only connectors have no live call; Polymarket and News are live, so they have a Test.
  await page.getByTestId("plugin-item-telegram").click()
  await expect(page.getByTestId("plugin-test-telegram")).toHaveCount(0)
  await expect(page.getByTestId("plugin-card-telegram")).toContainText("Config status only")
  await expect(page.getByTestId("plugin-config-telegram")).toContainText("pnpm bot")
  await page.getByTestId("plugin-item-polymarket").click()
  await expect(page.getByTestId("plugin-test-polymarket")).toHaveCount(1)
  await page.getByTestId("plugin-item-news").click()
  await expect(page.getByTestId("plugin-test-news")).toHaveCount(1)
  // Closing goes back to the chat.
  await page.keyboard.press("Escape")
  await expect(page).toHaveURL(/\/app$/)
})

test("a Test button shows the real call's result inline, and an error honestly", async ({ page }) => {
  await mockConnectors(page)
  await page.route("https://api.hyperliquid.xyz/info", (route) => route.fulfill(json(200, { ETH: "3412.5", BTC: "97000" })))
  await page.route("**/api/x402/summary", (route) => route.fulfill(json(402, { x402Version: 2, accepts: [] })))
  await page.route("**/api/audit", (route) => route.fulfill(json(502, { ok: false, error: "mirror_unavailable" })))
  await page.route("**/api/mcp", (route) =>
    route.fulfill(json(200, { jsonrpc: "2.0", id: 1, result: { tools: [{ name: "group_summary" }, { name: "explain_group" }] } })),
  )
  await page.goto("/app/plugins")

  await page.getByTestId("plugin-test-hyperliquid").click()
  await expect(page.getByTestId("plugin-result-hyperliquid")).toContainText("ETH mid $3,412.50")
  await page.getByTestId("plugin-item-x402").click()
  await page.getByTestId("plugin-test-x402").click()
  await expect(page.getByTestId("plugin-result-x402")).toContainText("402 Payment Required")
  await page.getByTestId("plugin-item-mcp").click()
  await page.getByTestId("plugin-test-mcp").click()
  await expect(page.getByTestId("plugin-result-mcp")).toContainText("Tools: group_summary, explain_group")

  await page.getByTestId("plugin-item-hedera").click()
  await page.getByTestId("plugin-test-hedera").click()
  await expect(page.getByTestId("plugin-result-hedera")).toContainText("Failed: Audit read failed (mirror_unavailable)")
})

test("a failed connector list shows an error with Retry, never a fake list", async ({ page }) => {
  await page.route("**/api/connectors", (route) => route.fulfill(json(500, { error: "Internal error." })))
  await page.goto("/app/plugins")
  await expect(page.getByTestId("plugin-load-error")).toContainText("HTTP 500")
  await expect(page.getByTestId("plugin-grid").locator("li")).toHaveCount(0)
})

test("Add connector shows the upcoming connectors, a generic setup and the single-use approval note", async ({ page }) => {
  await mockConnectors(page)
  await page.goto("/app/plugins")
  await page.getByTestId("plugin-add").click()
  const add = page.getByTestId("plugin-add-dialog")
  await expect(add).toBeVisible()
  // Polymarket and News are both live (read-only), so they are listed connectors, not upcoming ones.
  await expect(add.getByTestId("plugin-add-polymarket")).toHaveCount(0)
  await expect(add.getByTestId("plugin-add-news")).toHaveCount(0)
  await expect(add.getByTestId("plugin-add-more-dexs")).toContainText("More DEXs via MCP")
  await expect(add).toContainText("How to connect your own")
  await expect(add).toContainText("Connecting is read-only first")
  await expect(add).toContainText("single-use approval")
  await expect(add).not.toContainText("one-time key")
})

test("390px: the list, then the details with Back, and no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockConnectors(page)
  await page.goto("/app/plugins")
  await expect(page.getByTestId("plugin-item-hyperliquid")).toBeVisible()
  await expect(page.getByTestId("plugin-card-hyperliquid")).toBeHidden()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(await overflow()).toBe(0)
  await page.getByTestId("plugin-item-ens").click()
  await expect(page.getByTestId("plugin-card-ens")).toBeVisible()
  expect(await overflow()).toBe(0)
  await page.getByRole("button", { name: "Back" }).click()
  await expect(page.getByTestId("plugin-item-ens")).toBeVisible()
})
