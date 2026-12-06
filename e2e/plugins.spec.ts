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

test("Settings → Plugins lists Active and Not active plugins, filters them, and greys the venues on the way", async ({ page }) => {
  await mockConnectors(page)
  await page.route("https://api.hyperliquid.xyz/info", (route) => route.fulfill(json(200, { ETH: "3412.5", BTC: "97000" })))
  await page.goto("/app/plugins")
  await expect(page).toHaveURL(/\/app\/settings\?s=plugins$/)
  const modal = page.getByTestId("settings-modal")
  await expect(modal.getByRole("heading", { name: "Settings" })).toBeVisible()
  const active = page.getByTestId("plugins-active")
  const inactive = page.getByTestId("plugins-inactive")
  await expect(active.getByTestId("plugin-item-hyperliquid")).toContainText("Connector · Live")
  await expect(active.getByTestId("plugin-item-telegram")).toContainText("Skill · On")
  await expect(inactive.getByRole("listitem").filter({ has: page.getByTestId("plugin-item-openrouter") })).toContainText("Connect")
  await expect(inactive.getByTestId("plugin-soon")).toHaveCount(4)
  await expect(inactive.getByTestId("plugin-soon").first()).toContainText("Coming soon")
  // No dev-speak and no Test buttons.
  await expect(modal).not.toContainText(/not configured|Test\b/i)

  await page.getByTestId("plugin-kind-skill").click()
  await expect(page.getByTestId("plugin-item-hyperliquid")).toHaveCount(0)
  await expect(page.getByTestId("plugin-item-mcp")).toBeVisible()
  await expect(page.getByTestId("plugin-soon")).toHaveCount(0)
  await page.getByTestId("plugin-kind-all").click()
  await page.getByTestId("plugin-filter").fill("poly")
  await expect(page.getByTestId("plugins").getByRole("button", { name: /Polymarket/ })).toHaveCount(1)
  await expect(page.getByTestId("plugin-item-ens")).toHaveCount(0)

  // Closing goes back to the chat.
  await page.keyboard.press("Escape")
  await expect(page).toHaveURL(/\/app$/)
})

test("a plugin opens its connect flow: tabs across the top, a live check, the steps, and Link account by nickname", async ({ page }) => {
  await mockConnectors(page)
  await page.route("https://api.hyperliquid.xyz/info", (route) => route.fulfill(json(200, { ETH: "3412.5", BTC: "97000" })))
  await page.goto("/app/settings?s=plugins")
  await page.getByTestId("plugin-item-hyperliquid").click()
  const card = page.getByTestId("plugin-card-hyperliquid")
  await expect(card.getByTestId("plugin-tab-hyperliquid")).toHaveAttribute("aria-selected", "true")
  await expect(card.getByRole("tab")).toHaveCount(6)
  await expect(card.getByTestId("plugin-live-hyperliquid")).toHaveText("Live now: ETH mid $3,412.50")
  await expect(card.getByTestId("plugin-steps").getByRole("listitem")).toHaveCount(4)
  await expect(card.getByTestId("plugin-steps")).toContainText("Step 1")

  await card.getByLabel("Account name").fill("Main book")
  await card.getByLabel("Hyperliquid address").fill("0xnope")
  await card.getByTestId("plugin-link-add").click()
  await expect(card.getByTestId("plugin-link-msg")).toContainText("Invalid address")
  await card.getByLabel("Hyperliquid address").fill("0x1111111111111111111111111111111111111111")
  await card.getByTestId("plugin-link-add").click()
  await expect(card.getByTestId("plugin-link-msg")).toContainText("Main book is in your book, watch-only.")
  await expect(card).not.toContainText("0x1111")

  // Switching tabs stays in the flow; a skill has its own tabs.
  await card.getByTestId("plugin-tab-ens").click()
  await expect(page.getByTestId("plugin-card-ens")).toBeVisible()
  await page.getByTestId("plugin-back").click()
  await page.getByTestId("plugin-item-mcp").click()
  await expect(page.getByTestId("plugin-card-mcp").getByRole("tab")).toHaveCount(4)
  await expect(page.getByTestId("plugin-card-mcp")).toContainText("group_summary")
  await page.reload()
  await expect(page.getByTestId("plugin-card-mcp")).toBeVisible()
})

test("a live check that fails says so plainly", async ({ page }) => {
  await mockConnectors(page)
  await page.route("**/api/audit", (route) => route.fulfill(json(502, { ok: false, error: "mirror_unavailable" })))
  await page.goto("/app/settings?s=plugins&c=hedera")
  await expect(page.getByTestId("plugin-live-hedera")).toContainText("Not reachable: Audit read failed (mirror_unavailable)")
})

test("a failed plugin list shows an error with Retry, never a fake list", async ({ page }) => {
  await page.route("**/api/connectors", (route) => route.fulfill(json(500, { error: "Internal error." })))
  await page.goto("/app/settings?s=plugins")
  await expect(page.getByTestId("plugin-load-error")).toContainText("HTTP 500")
  await expect(page.getByTestId("plugins-active")).toHaveCount(0)
})

test("the account menu opens each section, and Strategies animates its steps up to the approval", async ({ page }) => {
  await mockConnectors(page)
  await page.goto("/app")
  for (const id of ["account", "permissions", "billing", "appearance"]) {
    await page.getByTestId("account-menu").click()
    await page.getByTestId(`account-menu-${id}`).click()
    await expect(page).toHaveURL(new RegExp(`s=${id}$`))
    await expect(page.getByTestId(`settings-${id}`)).toBeVisible()
    await page.keyboard.press("Escape")
  }
  await page.goto("/app/settings?s=account")
  await expect(page.getByTestId("settings-plan")).toHaveCount(0)
  await page.getByTestId("settings-nav-billing").click()
  await expect(page.getByTestId("settings-plan")).toContainText("Free")
  await page.getByTestId("settings-nav-strategies").click()
  const steps = page.getByTestId("strategy-steps")
  await expect(steps.locator("[data-approval=true]")).toContainText("You approve")
  await expect(steps.locator("[data-state=done]").first()).toBeVisible()
  await page.getByTestId("strategy-item-prediction").click()
  await expect(page).toHaveURL(/id=prediction/)
  await expect(page.getByTestId("strategy-prediction")).toContainText("Manual for now, in-app soon")
  await expect(page.getByTestId("strategy-prediction")).not.toContainText(/preview/i)
})

test("390px: the sections, then a plugin's flow with Back, and no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockConnectors(page)
  await page.goto("/app/settings")
  await expect(page.getByTestId("settings-nav-plugins")).toBeVisible()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(await overflow()).toBe(0)
  await page.getByTestId("settings-nav-plugins").click()
  await page.getByTestId("plugin-item-ens").click()
  await expect(page.getByTestId("plugin-card-ens")).toBeVisible()
  expect(await overflow()).toBe(0)
  await page.getByRole("button", { name: "Back", exact: true }).click()
  await expect(page.getByTestId("settings-nav-plugins")).toBeVisible()
})
