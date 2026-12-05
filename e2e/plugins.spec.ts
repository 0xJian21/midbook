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

test("cards render each connector's status from /api/connectors", async ({ page }) => {
  await mockConnectors(page)
  await page.goto("/app/plugins")
  await expect(page.getByRole("heading", { name: "Connectors" })).toBeVisible()
  await expect(page.getByTestId("plugin-status-hyperliquid")).toHaveText("Live")
  await expect(page.getByTestId("plugin-status-uniswap")).toHaveText("Read-only")
  await expect(page.getByTestId("plugin-status-telegram")).toHaveText("Configured")
  await expect(page.getByTestId("plugin-status-openrouter")).toHaveText("Not configured")
  await expect(page.getByTestId("plugin-status-polymarket")).toHaveText("Read-only")
  await expect(page.getByTestId("plugin-card-hyperliquid")).toContainText("Execute testnet")
  await expect(page.getByTestId("plugin-status-news")).toHaveText("Read-only")
  // Config-only connectors have no live call; Polymarket and News are live, so they have a Test.
  await expect(page.getByTestId("plugin-test-telegram")).toHaveCount(0)
  await expect(page.getByTestId("plugin-card-telegram")).toContainText("Config status only")
  await expect(page.getByTestId("plugin-test-polymarket")).toHaveCount(1)
  await expect(page.getByTestId("plugin-test-news")).toHaveCount(1)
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
  await page.getByTestId("plugin-test-x402").click()
  await expect(page.getByTestId("plugin-result-x402")).toContainText("402 Payment Required")
  await page.getByTestId("plugin-test-mcp").click()
  await expect(page.getByTestId("plugin-result-mcp")).toContainText("Tools: group_summary, explain_group")

  await page.getByTestId("plugin-test-hedera").click()
  await expect(page.getByTestId("plugin-result-hedera")).toContainText("Failed: Audit read failed (mirror_unavailable)")
})

test("a failed connector list shows an error with Retry, never a fake list", async ({ page }) => {
  await page.route("**/api/connectors", (route) => route.fulfill(json(500, { error: "Internal error." })))
  await page.goto("/app/plugins")
  await expect(page.getByTestId("plugin-load-error")).toContainText("HTTP 500")
  await expect(page.getByTestId("plugin-grid")).toHaveCount(0)
})

test("Add connector opens a dialog with the upcoming connectors and the one-time key note", async ({ page }) => {
  await mockConnectors(page)
  await page.goto("/app/plugins")
  await page.getByTestId("plugin-add").click()
  const dialog = page.getByRole("dialog", { name: "Add a connector" })
  await expect(dialog).toBeVisible()
  // Polymarket and News are both live (read-only), so they are cards on the page, not upcoming connectors.
  await expect(dialog.getByTestId("plugin-add-polymarket")).toHaveCount(0)
  await expect(dialog.getByTestId("plugin-add-news")).toHaveCount(0)
  await expect(dialog.getByTestId("plugin-add-more-dexs")).toContainText("More DEXs via MCP")
  await expect(dialog).toContainText("Connecting is read-only first")
  await expect(dialog).toContainText("one-time key")
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
})

test("390px layout has no horizontal overflow, with the dialog open too", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockConnectors(page)
  await page.goto("/app/plugins")
  await expect(page.getByTestId("plugin-card-hyperliquid")).toBeVisible()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(await overflow()).toBe(0)
  await page.getByTestId("plugin-add").click()
  await expect(page.getByRole("dialog")).toBeVisible()
  expect(await overflow()).toBe(0)
})
