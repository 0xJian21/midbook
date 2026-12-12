import { expect, test, type Page } from "@playwright/test"
import { dustMeta } from "./fixtures/dust"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, ONE, perUser, TWO } from "./fixtures/watchlist"

// The interactive Positions view on the demo book and on mocked wallets. Nothing reaches a network or executes.
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) })
const WALLET = "0x7777777777777777777777777777777777777777"
const perp = { type: "oneWay", position: { coin: "SOL", szi: "-0.001", entryPx: "100", positionValue: "0.10", unrealizedPnl: "0", leverage: { type: "cross", value: 3 }, liquidationPx: null } }
const wallet = {
  clearinghouseState: { marginSummary: { accountValue: "8000.00", totalMarginUsed: "0.00" }, withdrawable: "5000.00", assetPositions: [perp] },
  spotClearinghouseState: {
    balances: [
      { coin: "USDC", total: "5000.0", hold: "0.0" },
      { coin: "UETH", total: "1.0", hold: "0.0" },
      { coin: "HYPE", total: "0.01", hold: "0.0" },
    ],
  },
}
const market = { title: "Will SOL dip to $80?", outcome: "Yes", current_size: 100, current_value: 40, avg_price: 0.3, current_price: 0.4, unrealized_pnl: 10, token_id: "t1" }

let errors: string[] = []
let executed: string[] = []

test.beforeEach(async ({ page }) => {
  errors = []
  executed = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  page.on("request", (r) => /\/api\/(execute|audit)/.test(r.url()) && executed.push(`${r.method()} ${r.url()}`))
  // The shell asks the dev server for news, ENS and DeFi data: answer it all, so nothing reaches a network.
  await page.route("**/api/**", (route) => route.fulfill(json({ ok: false, error: "mocked" })))
})
test.afterEach(() => {
  expect(errors).toEqual([])
  expect(executed).toEqual([])
})

const rowIds = (page: Page) => page.locator('[data-testid^="pf-row-"]')
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function openMocked(page: Page, predictions = true) {
  await mockInfo(page, { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs }, { [WALLET]: wallet })
  if (predictions) await page.route("https://data-api.polymarket.com/**", (route) => route.fulfill(json({ data: [market] })))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/app/portfolio?tab=positions&address=${WALLET}`)
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 3 of 5")
}

test("demo: the summary tiles carry the book's figures", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("pf-net-worth")).toContainText("$190,300.00")
  await expect(page.getByTestId("pf-spot-perp")).toContainText("Spot $90.3K · Perp $81K")
  await expect(page.getByTestId("pf-net-delta")).toContainText("+$9,300.00")
  await expect(page.getByTestId("pf-net-delta")).toContainText("5.4% of gross exposure · net long")
  await expect(page.getByTestId("pf-upnl")).toContainText("+$400.00")
  await expect(page.getByTestId("pf-carry")).toContainText("+$19.44/day")
  await expect(page.getByTestId("pf-carry")).toContainText("APR +3.73%")
  await expect(page.getByTestId("pf-carry")).toContainText(/24h realized [-+]?\$/)
  await expect(page.getByTestId("pf-margin")).toContainText("20.0% used")
  await expect(page.getByTestId("pf-margin")).toContainText("Used $20K of $100K · Withdrawable $5K")
  await expect(page.getByTestId("pf-group-Hyperliquid")).toBeVisible()
  await expect(page.getByTestId("pf-breakdown")).toContainText("Net carry at current rates: +$19.44/day")
  expect(await noSidewaysScroll(page)).toBe(true)
})

test("demo: the summary also heads the Overview tab", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("pf-net-worth")).toContainText("$190,300.00")
  await expect(page.getByTestId("pf-group-Hyperliquid")).toHaveCount(0)
})

test("demo: sort reorders the rows and leaves the header alone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(rowIds(page)).toHaveCount(6)
  const header = await page.getByTestId("pf-summary").innerText()
  await expect(rowIds(page).last()).toHaveAttribute("data-testid", "pf-row-demo:perp:SOL")
  await page.getByTestId("pf-sort").selectOption("funding")
  await expect(rowIds(page).last()).toHaveAttribute("data-testid", "pf-row-demo:spot:USOL")
  expect(await page.getByTestId("pf-summary").innerText()).toBe(header)
})

test("filters: venue, search, type and hide-small each change the rows, never the header", async ({ page }) => {
  await openMocked(page)
  const header = await page.getByTestId("pf-summary").innerText()

  await page.getByTestId("pf-venue-Polymarket").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 1 of 5")
  await expect(rowIds(page)).toHaveCount(1)
  await page.getByTestId("pf-venue-Hyperliquid").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 3 of 5")
  await page.getByTestId("pf-venue-All").click()

  await page.getByTestId("pf-hide-small").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 5 of 5")
  await page.getByTestId("pf-hide-small").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 3 of 5")

  await page.getByTestId("pf-search").fill("eth")
  await expect(rowIds(page)).toHaveCount(1)
  await page.getByTestId("pf-search").press("Escape")
  await expect(page.getByTestId("pf-search")).toHaveValue("")

  await page.getByTestId("pf-type-spot").click()
  await expect(rowIds(page)).toHaveCount(1)
  await page.getByTestId("pf-type-short").click()
  await expect(page.getByTestId("pf-empty")).toContainText("No positions match these filters.")
  await page.getByTestId("pf-hide-small").click()
  await expect(rowIds(page)).toHaveCount(1)
  await page.getByTestId("pf-type-hedged").click()
  await expect(page.getByTestId("pf-empty")).toBeVisible()

  await page.getByTestId("pf-reset").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 3 of 5")
  expect(await page.getByTestId("pf-summary").innerText()).toBe(header)
})

test("a venue card collapses", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("pf-group-Hyperliquid").getByRole("button").first().click()
  await expect(rowIds(page)).toHaveCount(0)
  await page.getByTestId("pf-group-Hyperliquid").getByRole("button").first().click()
  await expect(rowIds(page)).toHaveCount(6)
})

test("expanding a perp row shows entry, mark, liquidation distance, funding and coverage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  const row = page.getByTestId("pf-row-demo:perp:ETH")
  await expect(row).toHaveAttribute("aria-expanded", "false")
  await row.click()
  await expect(row).toHaveAttribute("aria-expanded", "true")
  const detail = page.getByTestId("pf-detail-demo:perp:ETH")
  await expect(detail.getByTestId("pf-d-entry")).toContainText("$3,100.00 → $3,000.00")
  await expect(detail.getByTestId("pf-d-liq")).toContainText("+30.00%")
  await expect(detail.getByTestId("pf-d-funding")).toContainText("+0.0010%/h · +8.76% APR")
  await expect(detail.getByTestId("pf-d-funding")).toContainText("you receive")
  await expect(detail.getByTestId("pf-d-coverage")).toContainText("70.0%")
  await row.click()
  await expect(detail).toHaveCount(0)
})

test("a position near liquidation says so", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("pf-row-demo:perp:SOL").click()
  await expect(page.getByTestId("pf-detail-demo:perp:SOL")).toContainText("Near liquidation")
})

test("390px: the detail opens as a sheet, Escape closes it and focus returns to the row", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("pf-summary")).toBeVisible()
  expect(await noSidewaysScroll(page)).toBe(true)
  const row = page.getByTestId("pf-row-demo:perp:ETH")
  await row.click()
  const sheet = page.getByRole("dialog", { name: "ETH position details" })
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole("button", { name: "Close" })).toBeFocused()
  // Tab stays inside the sheet.
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab")
  await expect(sheet.locator(":focus")).toHaveCount(1)
  expect(await noSidewaysScroll(page)).toBe(true)
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveCount(0)
  await expect(row).toBeFocused()
})

test("Hedge / Manage fills the chat box and sends nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("pf-row-demo:spot:UETH").click()
  await page.getByTestId("pf-hedge-cta").click()
  await expect(page).toHaveURL(/\/app\?ask=Hedge%20my%20ETH%20spot%20with%20a%20ETH%20perp%20short\./)
  await expect(page.locator("textarea")).toHaveValue("Hedge my ETH spot with a ETH perp short.")
})

test("Hedge / Manage on a perp asks for a hedge check", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("pf-row-demo:perp:HYPE").click()
  await page.getByTestId("pf-hedge-cta").click()
  await expect(page.locator("textarea")).toHaveValue("Check my HYPE hedge: drift, funding and liquidation distance.")
})

test("a Polymarket row is read-only", async ({ page }) => {
  await openMocked(page)
  const group = page.getByTestId("pf-group-Polymarket")
  await expect(group).toContainText("Will SOL dip to $80?")
  await expect(group).toContainText("+$10.00")
  await expect(group.getByRole("button").first()).toBeVisible()
  await expect(group.getByTestId("pf-hedge-cta")).toHaveCount(0)
})

test("a Polymarket outage is stated on its card", async ({ page }) => {
  await mockInfo(page, { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs }, { [WALLET]: wallet })
  await page.route("https://data-api.polymarket.com/**", (route) => route.fulfill({ status: 500, body: "boom" }))
  await page.goto(`/app/portfolio?tab=positions&address=${WALLET}`)
  await expect(page.getByTestId("table-predictions")).toContainText("Polymarket did not answer")
  expect(errors.length).toBeGreaterThan(0)
  errors = []
})

test("a failed wallet turns the header to dashes while the loaded wallet's rows stay", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: perUser[ONE], [TWO]: "fail" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?tab=positions")
  for (const a of [ONE, TWO]) {
    await page.getByLabel("Wallet address").fill(a)
    await page.getByRole("button", { name: "Add" }).click()
  }
  await expect(page.getByTestId("partial-note")).toBeVisible()
  await expect(page.getByTestId("pf-row-" + ONE + ":perp:ETH")).toBeVisible()
  for (const t of ["pf-net-worth", "pf-net-delta", "pf-upnl", "pf-carry", "pf-margin"])
    await expect(page.getByTestId(t).locator("p").first()).toHaveText("—")
  await expect(page.getByTestId("pf-breakdown")).toContainText("Net carry at current rates: — · Unrealized PnL: —")
  // Two failed requests are expected: the info API answers 500 for the failed wallet.
  errors = errors.filter((e) => !e.includes("500"))
})
