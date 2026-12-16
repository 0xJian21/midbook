import { addWallet } from "./fixtures/wallets"
import { expect, test, type Locator, type Page } from "@playwright/test"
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

// The summary count-up tweens: wait until two reads 300 ms apart agree, so a snapshot is the settled text.
const settledSummary = async (page: Page) => {
  const summary = page.getByTestId("pf-summary")
  let last = ""
  await expect
    .poll(async () => {
      const now = (await summary.textContent()) ?? ""
      const settled = now === last
      last = now
      return settled
    }, { intervals: [300] })
    .toBe(true)
  return last
}

const rowIds = (page: Page) => page.locator('[data-testid^="pf-row-"]')
const expectAnchoredToBottom = async (page: Page, sheet: Locator) => {
  const [box, viewport] = [await sheet.boundingBox(), page.viewportSize()!]
  expect(Math.abs(box!.y + box!.height - viewport.height)).toBeLessThanOrEqual(1)
  expect(box!.x).toBe(0)
  expect(box!.width).toBe(viewport.width)
}
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
const legs = (page: Page) => page.getByTestId("positions-segment-legs").click()
const predictions = (page: Page) => page.getByTestId("positions-segment-predictions").click()

async function openMocked(page: Page, predictions = true) {
  await mockInfo(page, { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs }, { [WALLET]: wallet })
  if (predictions) await page.route("https://data-api.polymarket.com/**", (route) => route.fulfill(json({ data: [market] })))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`/app/portfolio?tab=positions&address=${WALLET}`)
  await expect(page.getByTestId("portfolio-hero")).toBeVisible()
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(0)
}

test("demo: the hero carries the book's figures", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("portfolio-hero")).toBeVisible()
  await expect(page.getByTestId("pf-net-worth")).toContainText("$190,300")
  await expect(page.getByTestId("pf-net-worth")).not.toContainText("$190,300.00")
  await expect(page.getByTestId("pf-spot-perp")).toContainText("53% / 47%")
  await expect(page.getByTestId("pf-net-delta")).toContainText("+$9,300")
  await expect(page.getByTestId("pf-net-delta")).toContainText("5.4% of gross exposure · net long")
  await expect(page.getByTestId("pf-upnl")).toContainText("+$400.00")
  await expect(page.getByTestId("pf-carry")).toContainText("+$19.44/day")
  await expect(page.getByTestId("pf-carry")).toContainText("+3.73% APR")
  await expect(page.getByTestId("pf-margin")).toContainText("20.0%")
  await expect(page.getByTestId("pf-margin")).toContainText("$20K of $100K · $5K withdrawable")
  await expect(page.getByTestId("pf-breakdown")).toContainText("Net carry at current rates: +$19.44/day")
  expect(await noSidewaysScroll(page)).toBe(true)
})

test("hero numbers never wrap at 1440 with Signals open, or at 1024", async ({ page }) => {
  for (const [width, signals] of [[1440, true], [1024, false]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/app/portfolio?demo=1&tab=positions")
    if (signals) await page.getByTestId("signals-toggle").click()
    for (const id of ["pf-net-worth", "pf-net-delta", "pf-margin"]) {
      const value = page.getByTestId(id).locator("p").first()
      await expect(value).toBeVisible()
      const box = await value.boundingBox()
      expect(box!.height).toBeLessThan(48)
    }
    // The Signals panel slides in, so the page settles before it is measured.
    await expect.poll(() => noSidewaysScroll(page)).toBe(true)
  }
})

test("demo: the hero also heads the Overview tab", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("pf-net-worth")).toContainText("$190,300")
  await expect(page.getByTestId("pf-group-Hyperliquid")).toHaveCount(0)
})

test("one view at a time: each leg is in exactly one list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("positions-segment-groups")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(3)
  await expect(rowIds(page)).toHaveCount(0)
  await legs(page)
  await expect(rowIds(page)).toHaveCount(6)
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(0)
  await predictions(page)
  await expect(page.getByTestId("pf-empty")).toHaveText("No Polymarket positions in these wallets.")
  await expect(rowIds(page)).toHaveCount(0)
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(0)
  await page.getByTestId("positions-segment-groups").click()
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(3)
})

test("no internal milestone names are visible on the Positions tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("hedge-group-expand").first().click()
  await expect(page.getByTestId("intent-notional")).toBeVisible()
  expect(await page.locator("main").innerText()).not.toMatch(/\bM\d\b/)
})

test("the Signals pill is in the page header row, not floating, and Signals opens at 1440", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  const pill = page.getByTestId("signals-toggle")
  await expect(pill).toBeVisible()
  expect(await pill.evaluate((el) => getComputedStyle(el).position)).not.toBe("fixed")
  const [pillBox, headerBox] = await Promise.all([pill.boundingBox(), page.locator("main > header").boundingBox()])
  expect(pillBox!.y).toBeGreaterThanOrEqual(headerBox!.y)
  expect(pillBox!.y + pillBox!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height)
  expect(pillBox!.height).toBe(32)
  await pill.click()
  await expect(page.getByTestId("signals-aside")).toBeVisible()
})

test("expanding a hedge group shows its legs and Position, Risk and Income facts", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("group-ETH").getByTestId("hedge-group-expand").click()
  const detail = page.getByTestId("group-detail-ETH")
  for (const title of ["Position", "Risk", "Income"]) await expect(detail.getByRole("heading", { name: title, exact: true })).toBeVisible()
  await expect(detail.getByTestId("pf-d-entry")).toContainText("$3,100.00 → $3,000.00")
  await expect(detail.getByTestId("pf-hedge-cta")).toHaveText("Draft hedge")
  await expect(detail.getByRole("link", { name: "Manage" })).toBeVisible()
  await expect(detail.getByTestId("pf-hedge-cta")).toHaveCSS("background-color", "rgb(110, 139, 255)")
})

test("demo: sort reorders the rows and leaves the header alone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await legs(page)
  await expect(rowIds(page)).toHaveCount(6)
  const header = await settledSummary(page)
  await expect(rowIds(page).last()).toHaveAttribute("data-testid", "pf-row-demo:perp:SOL")
  await page.getByTestId("pf-sort-trigger").click()
  await page.getByTestId("pf-sort").selectOption("funding")
  await expect(rowIds(page).last()).toHaveAttribute("data-testid", "pf-row-demo:spot:USOL")
  await expect(page.getByTestId("pf-summary")).toHaveText(header)
})

test("filters: venue, search and hide-small each change the rows, never the header", async ({ page }) => {
  await openMocked(page)
  const header = await settledSummary(page)
  await legs(page)
  await expect(rowIds(page)).toHaveCount(2)
  await expect(page.getByTestId("pf-count")).toHaveCount(0)

  await page.getByTestId("pf-venue-trigger").click()
  await page.getByTestId("pf-venue-Polymarket").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 1 of 5 · Clear")
  await expect(page.getByTestId("pf-empty")).toContainText("No legs match these filters.")
  await page.getByTestId("pf-venue-Hyperliquid").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 3 of 5 · Clear")
  await page.getByTestId("pf-venue-All").click()
  await expect(page.getByTestId("pf-count")).toHaveCount(0)

  await page.getByTestId("pf-sort-trigger").click()
  await page.getByTestId("pf-hide-small").click()
  await expect(page.getByTestId("pf-count")).toHaveText("Showing 5 of 5 · Clear")
  await expect(rowIds(page)).toHaveCount(4)
  await page.getByTestId("pf-hide-small").click()
  await expect(page.getByTestId("pf-count")).toHaveCount(0)

  await page.getByTestId("pf-search").fill("eth")
  await expect(rowIds(page)).toHaveCount(1)
  await page.getByTestId("pf-search").press("Escape")
  await expect(page.getByTestId("pf-search")).toHaveValue("")

  await page.getByTestId("pf-search").fill("zzz")
  await expect(page.getByTestId("pf-empty")).toContainText("No legs match these filters.")
  await page.getByTestId("pf-reset").click()
  await expect(page.getByTestId("pf-count")).toHaveCount(0)
  await expect(rowIds(page)).toHaveCount(2)
  await expect(page.getByTestId("pf-summary")).toHaveText(header)
})

test("expanding a perp leg shows entry, mark, liquidation distance, funding and coverage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await legs(page)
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

test("an unhedged spot leg is tagged, a hedged one is not", async ({ page }) => {
  await openMocked(page)
  await legs(page)
  await expect(page.getByTestId("pf-row-" + WALLET + ":spot:UETH")).toContainText("Not hedged")
  await expect(page.getByTestId("pf-row-" + WALLET + ":spot:USDC")).toContainText("Cash")
})

test("a position near liquidation says so", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await legs(page)
  await page.getByTestId("pf-row-demo:perp:SOL").click()
  await expect(page.getByTestId("pf-detail-demo:perp:SOL")).toContainText("Near liquidation")
})

test("390px: no sideways scroll, groups are cards with a fully visible chip, Carry and PnL starts collapsed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("portfolio-hero")).toBeVisible()
  await expect(page.getByTestId("hedge-group-card")).toHaveCount(3)
  await expect(page.getByTestId("hedge-group-row")).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  for (const chip of await page.locator('[data-testid^="status-"]:not([data-testid^="status-reason"])').all()) {
    const box = (await chip.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  }
  await expect(page.getByTestId("pf-breakdown-toggle")).toHaveAttribute("aria-expanded", "false")
  await legs(page)
  await expect(rowIds(page)).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test("390px: the filter icon opens a sheet with Venue, Sort and Hide small", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("positions-filter-open").click()
  const sheet = page.getByTestId("positions-filter-sheet")
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId("pf-venue-All")).toBeVisible()
  await expect(sheet.getByTestId("pf-sort")).toBeVisible()
  await expect(sheet.getByTestId("pf-hide-small")).toBeVisible()
  await expectAnchoredToBottom(page, sheet)
  await expect(sheet.getByTestId("sheet-handle")).toBeVisible()
  await page.getByRole("button", { name: "Close filters" }).click({ position: { x: 190, y: 40 } })
  await expect(sheet).toHaveCount(0)
  await page.getByTestId("positions-filter-open").click()
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveCount(0)
})

test("390px: a group card opens the detail sheet with grouped facts", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("group-ETH").getByRole("button", { name: "ETH details" }).click()
  const sheet = page.getByTestId("position-detail-sheet")
  await expect(sheet).toBeVisible()
  await expectAnchoredToBottom(page, sheet)
  await expect(sheet.getByTestId("sheet-handle")).toBeVisible()
  for (const title of ["Position", "Risk", "Income"]) await expect(sheet.getByRole("heading", { name: title, exact: true })).toBeVisible()
  expect(await noSidewaysScroll(page)).toBe(true)
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveCount(0)
})

test("390px: the detail opens as a sheet, Escape closes it and focus returns to the row", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("pf-summary")).toBeVisible()
  expect(await noSidewaysScroll(page)).toBe(true)
  await legs(page)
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

test("Draft hedge on a spot leg fills the chat box and sends nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await legs(page)
  await page.getByTestId("pf-row-demo:spot:UETH").click()
  await page.getByTestId("pf-hedge-cta").click()
  await expect(page).toHaveURL(/\/app\?ask=Hedge%20my%20ETH%20spot%20with%20a%20ETH%20perp%20short\./)
  await expect(page.locator("textarea")).toHaveValue("Hedge my ETH spot with a ETH perp short.")
})

test("Draft hedge on a perp leg asks for a hedge check", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await legs(page)
  await page.getByTestId("pf-row-demo:perp:HYPE").click()
  await page.getByTestId("pf-hedge-cta").click()
  await expect(page.locator("textarea")).toHaveValue("Check my HYPE hedge: drift, funding and liquidation distance.")
})

test("a Polymarket row is read-only", async ({ page }) => {
  await openMocked(page)
  await predictions(page)
  const group = page.getByTestId("pf-group-Polymarket")
  await expect(group).toContainText("Will SOL dip to $80?")
  await expect(group).toContainText("+$10.00")
  await expect(group.getByTestId("pf-hedge-cta")).toHaveCount(0)
})

test("a Polymarket outage is stated on the Predictions view", async ({ page }) => {
  await mockInfo(page, { metaAndAssetCtxs: dustMeta.metaAndAssetCtxs }, { [WALLET]: wallet })
  await page.route("https://data-api.polymarket.com/**", (route) => route.fulfill({ status: 500, body: "boom" }))
  await page.goto(`/app/portfolio?tab=positions&address=${WALLET}`)
  await predictions(page)
  await expect(page.getByTestId("pf-empty")).toContainText("Polymarket did not answer")
  expect(errors.length).toBeGreaterThan(0)
  errors = []
})

test("a failed wallet turns the header to dashes while the loaded wallet's rows stay", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: perUser[ONE], [TWO]: "fail" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?tab=positions")
  for (const a of [ONE, TWO]) await addWallet(page, a)
  // The wallet that answered still counts: totals show, with a neutral Partial chip and a Retry strip.
  await expect(page.getByTestId("partial-chip")).toContainText("Partial · 1 of 2 wallets")
  await expect(page.getByTestId("status-strip")).toContainText("Hyperliquid didn't answer")
  await expect(page.getByTestId("status-strip").getByRole("button", { name: "Retry" })).toBeVisible()
  await legs(page)
  await expect(page.getByTestId("pf-row-" + ONE + ":perp:ETH")).toBeVisible()
  await expect(page.getByTestId("pf-net-worth").locator("p").first()).not.toHaveText("—")
  // Two failed requests are expected: the info API answers 500 for the failed wallet.
  errors = errors.filter((e) => !e.includes("500"))
})

// Hero anchors and the secondary stats: no value overflows its box and no two value boxes intersect.
const heroValues = (page: Page) => page.getByTestId("portfolio-hero").locator("p.num, dd.num")
async function expectHeroFits(page: Page) {
  const boxes = await heroValues(page).evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { overflow: el.scrollWidth > el.clientWidth, x: r.x, y: r.y, w: r.width, h: r.height }
    }),
  )
  expect(boxes.length).toBeGreaterThanOrEqual(5)
  for (const [i, a] of boxes.entries()) {
    expect(a.overflow).toBe(false)
    for (const b of boxes.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
  }
}

for (const tab of ["overview", "positions"]) {
  test(`hero values never overflow or overlap on ${tab} at 1440 with Signals open, 1024 and 390`, async ({ page }) => {
    for (const [width, signals] of [[1440, true], [1024, false], [390, false]] as const) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/app/portfolio?demo=1&tab=${tab}`)
      await expect(page.getByTestId("portfolio-hero")).toBeVisible()
      if (signals) {
        await page.getByTestId("signals-toggle").click()
        await expect(page.getByTestId("signals-aside")).toBeVisible()
      }
      await expect.poll(() => noSidewaysScroll(page)).toBe(true)
      await expectHeroFits(page)
    }
  })
}

test("hero anchors are whole dollars at 1440 and 390", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/app/portfolio?demo=1&tab=positions")
    await expect(page.getByTestId("pf-net-worth").locator("p").first()).toHaveText("$190,300")
    await expect(page.getByTestId("pf-net-delta").locator("p").first()).toHaveText("+$9,300")
  }
})

test("the page background is continuous: the document ends where the layout root ends", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("portfolio-hero")).toBeVisible()
  const [docHeight, rootBottom] = await page.evaluate(() => [document.documentElement.scrollHeight, document.querySelector("#root > div")!.getBoundingClientRect().bottom + window.scrollY])
  expect(Math.abs(docHeight - rootBottom)).toBeLessThanOrEqual(1)
})
