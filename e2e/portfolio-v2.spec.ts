import { openWallets, setCounted } from "./fixtures/wallets"
import { expect, test, type Page } from "@playwright/test"

// Portfolio v2 on the demo portfolio. Every /api route and the Hyperliquid info API are mocked or
// refused: nothing reaches a chain, Polymarket or a news site, and nothing executes.
const json = (status: number, body: unknown) => ({ status, contentType: "application/json", body: JSON.stringify(body) })
const MARKET = {
  id: "9",
  question: "Will SOL dip to $80 in December?",
  slug: "sol-80",
  url: "https://polymarket.com/event/sol-80",
  outcomes: [
    { name: "Yes", price: 0.3 },
    { name: "No", price: 0.7 },
  ],
  volume24h: 500_000,
  endDate: "2026-12-31T17:00:00.000Z",
  underlying: "SOL",
}
const VITALIK = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"

async function mockApis(page: Page) {
  await page.route("**/api/**", (route) => route.fulfill(json(503, { ok: false, error: "upstream_failed" })))
  await page.route("https://api.hyperliquid.xyz/**", (route) => route.abort())
  await page.route("**/api/news/feed**", (route) => route.fulfill(json(200, { ok: true, fetchedAt: 1, items: [] })))
  await page.route("**/api/polymarket/trending**", (route) => route.fulfill(json(200, { ok: true, fetchedAt: 1, markets: [MARKET] })))
  await page.route("**/api/ens?name=**", (route) => {
    const name = new URL(route.request().url()).searchParams.get("name")
    return route.fulfill(json(200, { ok: true, name, address: name === "vitalik.eth" ? VITALIK : null }))
  })
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockApis(page)
})

test("overview: breakdown by category and platform, top groups, insights; positions one view at a time", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("breakdown-holdings")).toContainText("$90,300.00")
  await expect(page.getByTestId("breakdown-perps")).toContainText("$81,000.00")
  await page.getByTestId("breakdown-platform").click()
  await expect(page.getByTestId("breakdown-Hyperliquid")).toContainText("$171,300.00")
  await expect(page.getByTestId("top-group")).toHaveCount(3)
  await expect(page.getByTestId("top-group").first().getByText(/Healthy|Drifting|Breached/)).toBeVisible()
  await expect(page.getByTestId("top-holding")).toHaveCount(0)
  // Never an empty card: the demo has no price moves, so Gainers and losers is not rendered.
  await expect(page.getByTestId("movers")).toHaveCount(0)
  await expect(page.getByTestId("insight-concentration")).toContainText("HYPE is 58%")
  // No connector status, no "soon" chips.
  await expect(page.locator("main")).not.toContainText(/No connector yet|soon/)

  await page.getByTestId("tab-positions").click()
  await expect(page).toHaveURL(/tab=positions/)
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(3)
  await expect(page.getByTestId("table-holdings")).toHaveCount(0)
  await page.getByTestId("positions-segment-predictions").click()
  await expect(page.getByTestId("pf-empty")).toHaveText("No Polymarket positions in these wallets.")
})

test("link map: link a hedge pair from the form and by dragging a bubble; links persist", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  await page.getByTestId("tab-map").click()
  await expect(page.getByTestId("map-node-demo:spot:USOL")).toBeVisible()
  await page.getByRole("button", { name: "Add pair" }).click()
  await page.getByTestId("link-spot").selectOption("demo:spot:USOL")
  await page.getByTestId("link-target").selectOption("demo:perp:SOL")
  await page.getByTestId("link-submit").click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /^Pairs/ }).click()
  await expect(page.getByTestId("map-link-stats")).toHaveText("net exposure $300.00 · drift +2.91% (over 2%)")
  await page.keyboard.press("Escape")

  // Drag the HYPE spot bubble onto the ETH perp bubble.
  const from = (await page.getByTestId("map-node-demo:spot:HYPE").boundingBox())!
  const to = (await page.getByTestId("map-node-demo:perp:ETH").boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(page.getByTestId("map-status")).toHaveText("Linked HYPE spot to the ETH perp.")
  await page.getByRole("button", { name: /^Pairs/ }).click()
  await expect(page.getByTestId("map-link")).toHaveCount(2)

  await page.reload()
  await page.getByTestId("tab-map").click()
  await page.getByRole("button", { name: /^Pairs/ }).click()
  await expect(page.getByTestId("map-link")).toHaveCount(2)
  await page.getByRole("button", { name: "Unlink HYPE" }).click()
  await expect(page.getByTestId("map-link")).toHaveCount(1)
})

test("Auto-link pairs offsetting spot and short perps", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1&tab=map")
  await page.getByTestId("auto-link").click()
  await expect(page.getByTestId("map-status")).toContainText(/Linked \d+ hedge pairs?\./)
  await page.getByRole("button", { name: /^Pairs/ }).click()
  await expect(page.getByTestId("map-link").first()).toBeVisible()
  // The demo book is fully paired, so nothing is outlined as unhedged.
  await expect(page.getByTestId("map-status")).toHaveText("Linked 3 hedge pairs. Everything is paired.")
  await expect(page.locator("[data-open=true]")).toHaveCount(0)
})

test("a Polymarket market dragged from the right panel lands on the map and links as a hedge", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  await page.getByTestId("tab-map").click()
  await page.getByTestId("signals-toggle").click()
  await page.getByTestId("signals-tab-predictions").click()
  await page.getByTestId("signal-market").dragTo(page.getByTestId("map-canvas"))
  await expect(page.getByTestId("map-market")).toContainText(MARKET.question)
  await page.getByRole("button", { name: "Add pair" }).click()
  await page.getByTestId("link-spot").selectOption("demo:spot:USOL")
  await page.getByTestId("link-target").selectOption(`m:${MARKET.question}`)
  await page.getByTestId("link-submit").click()
  await page.getByRole("button", { name: /^Pairs/ }).click()
  await expect(page.getByTestId("map-link")).toContainText(`“${MARKET.question}”`)
  await expect(page.getByTestId("map-link")).toContainText("you place it on Polymarket")
})

test("Analyse portfolio: findings and suggested intents; Reject, Accept and Adjust hand the fix to a chat", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  await page.getByTestId("analyse-run").click()
  await expect(page.getByTestId("finding-concentration")).toContainText("HYPE is 58%")
  await expect(page.getByTestId("finding-drift")).toContainText("ETH +30.00%, SOL +2.91% past your 2% threshold")
  await expect(page.getByTestId("finding-funding")).toContainText("earn about")
  await expect(page.getByTestId("suggestion-ETH")).toContainText("Over your limits")
  await expect(page.getByTestId("suggestion-SOL")).toContainText("Within your limits")
  await page.getByTestId("suggestion-reject-SOL").click()
  await expect(page.getByTestId("suggestion-SOL")).toHaveCount(0)

  // Adjust the over-cap ETH fix down to $100: the chat states it at that size, within the caps.
  await page.getByTestId("suggestion-size-ETH").fill("100")
  await page.getByTestId("suggestion-adjust-ETH").click()
  await expect(page).toHaveURL(/\/app\/c\//)
  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
  await expect(page.getByTestId("draft-card-ETH")).toContainText("about $99.90")
})

test("cluster: name it, add an ENS name, tick which addresses count", async ({ page }) => {
  await page.goto("/app/portfolio")
  await page.getByTestId("cluster-name").fill("Basis book")
  await page.getByLabel("Wallet address").fill("nobody.eth")
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByText("nobody.eth does not point to an address.")).toBeVisible()
  await page.getByLabel("Wallet address").fill("vitalik.eth")
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByText("1 wallet · 1 counted")).toBeVisible()
  await openWallets(page)
  await expect(page.getByTestId("address-row")).toHaveText("vitalik.eth")
  await setCounted(page, "vitalik.eth", false)
  await expect(page.getByText("1 wallet · 0 counted")).toBeVisible()
  await page.reload()
  await expect(page.getByTestId("cluster-name")).toHaveValue("Basis book")
  await openWallets(page)
  await expect(page.getByTestId("address-row")).toHaveText("vitalik.eth")
})

test("390px: the overview, positions, map and analysis fit without sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("breakdown")).toBeVisible()
  await page.getByTestId("analyse-run").click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByTestId("tab-positions").click()
  await expect(page.getByTestId("hedge-group-card").first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByTestId("tab-map").click()
  await expect(page.getByTestId("map-canvas")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
