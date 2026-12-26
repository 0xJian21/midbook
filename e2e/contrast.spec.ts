import axe from "axe-core"
import { expect, test, type Page } from "@playwright/test"

// WCAG AA on the console's dark cards: axe with its A and AA rules, contrast included. Everything is mocked.
const connector = (id: string, name: string, status: string) => ({ id, name, summary: `${name} summary`, note: "", status, capabilities: [] })
const CONNECTORS = {
  offline: false,
  connectors: [
    connector("hyperliquid", "Hyperliquid", "live"),
    connector("polymarket", "Polymarket", "read_only"),
    connector("mcp", "MCP server", "read_only"),
    connector("openrouter", "OpenRouter LLM", "not_configured"),
  ],
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => url.origin !== baseURL, (route) => route.abort())
  await page.route("**/api/connectors", (route) => route.fulfill({ json: CONNECTORS }))
})

async function violations(page: Page) {
  // Colours are judged at rest, not halfway through a transition.
  await page.addStyleTag({ content: "*, ::before, ::after { transition: none !important }" })
  await page.evaluate(axe.source)
  return page.evaluate(async () => {
    const { violations } = await (window as unknown as { axe: typeof axe }).axe.run(document, {
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      // Experimental: it wants the same word order, and a map bubble is read as "HYPE spot, $50,000".
      rules: { "label-content-name-mismatch": { enabled: false } },
    })
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message ?? ""}`))
  })
}

for (const strategy of ["basis", "prediction"]) {
  test(`every step of the ${strategy} strategy is readable, whether done, running or still to come`, async ({ page }) => {
    await page.clock.install()
    await page.goto(`/app/strategies?s=${strategy}`)
    await expect(page.getByTestId(`strategy-${strategy}`)).toBeVisible()
    await page.clock.pauseAt(Date.now() + 60_000)
    // The walk is on a timer: scan it with most steps still to come, then with most of them done.
    for (const state of ["next", "done"]) {
      const steps = page.getByTestId("strategy-steps").locator(`li[data-state=${state}]`)
      await expect(async () => {
        await page.clock.runFor(900)
        expect(await steps.count()).toBeGreaterThan(4)
      }).toPass()
      // axe waits on timers, so the clock runs while it scans.
      await page.clock.resume()
      expect(await violations(page), state).toEqual([])
      await page.clock.pauseAt(Date.now() + 600_000 * (state === "next" ? 1 : 2))
    }
  })
}

for (const [name, path, ready] of [
  ["the plugin list", "/app/plugins", "plugin-soon"],
  ["a plugin's connect flow", "/app/plugins?c=hyperliquid", "plugin-card-hyperliquid"],
  ["a skill's connect flow", "/app/plugins?c=mcp", "plugin-card-mcp"],
  ["the chat", "/app", "lock-line"],
  ["Permissions", "/app/settings?s=permissions", "settings-modal"],
  ["the Uniswap page", "/app/lp", "lp-page"],
  ["the demo portfolio", "/app/portfolio?demo=1&tab=positions", "group-SOL"],
  ["the link map", "/app/portfolio?demo=1&tab=map", "map-status"],
]) {
  test(`${name} passes the WCAG AA rules`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByTestId(ready).first()).toBeVisible()
    expect(await violations(page)).toEqual([])
  })
}

test("a trending token's button is named with the price and change it shows", async ({ page }) => {
  const token = { id: "sol", symbol: "SOL", name: "Solana", image: null, priceUsd: 150, change24h: 2.5, sparkline: [1, 2] }
  await page.route("**/api/tokens/trending**", (route) => route.fulfill({ json: { ok: true, fetchedAt: 1, tokens: [token] } }))
  await page.goto("/app")
  const button = page.getByTestId("home-token")
  await expect(button).toHaveAccessibleName(/^Add to chat: SOL \+2\.5% \$150/)
  await button.click()
  await expect(button).toHaveAccessibleName(/^Remove from chat: SOL \+2\.5% \$150/)
})
