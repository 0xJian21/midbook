import { expect, test, type Page } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"
import { busyUser, cappedUser, defaults, NOW, noCapital, FOUR, ONE, perUser, THREE, TWO } from "./fixtures/snapshot"

// Pin the clock, timezone and locale so every date and figure is the same on any machine.
test.use({ timezoneId: "UTC", locale: "en-US" })
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(NOW))
})

const TIP = "Hyperliquid's public data doesn't include this."
const net = (p: Page) => p.getByTestId("snapshot-net")
const bars = (p: Page) => p.locator('[data-testid="chart-daily"] [data-testid="bar"]')
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true })
const tab = (p: Page, id: "overview" | "positions") => p.getByTestId(`tab-${id}`).click()
// Positions opens on hedge groups: the single legs of the fixtures are in All legs.
const legsTab = async (p: Page) => {
  await tab(p, "positions")
  await p.getByTestId("positions-segment-legs").click()
}
const leg = (p: Page, coin: string) => p.locator(`[data-testid^="pf-row-"][data-testid$=":perp:${coin}"]`)

async function open(page: Page, ...addresses: string[]) {
  await mockInfo(page, defaults, perUser)
  await page.goto(`/app/portfolio?address=${addresses[0]}`)
  for (const a of addresses.slice(1)) {
    await page.getByLabel("Wallet address").fill(a)
    await page.getByRole("button", { name: "Add" }).click()
  }
}

test("chart toggle: Cumulative by default, switch to Daily and back", async ({ page }) => {
  await open(page, ONE)
  await expect(net(page)).toHaveText("+$38.60")
  await expect(button(page, "Cumulative")).toHaveAttribute("aria-pressed", "true")
  await expect(button(page, "Daily")).toHaveAttribute("aria-pressed", "false")
  await expect(page.getByTestId("chart-cumulative")).toBeVisible()
  await expect(page.getByTestId("chart-daily")).toHaveCount(0)
  // A real line, not an empty chart.
  await expect(page.locator('[data-testid="chart-cumulative"] path.recharts-area-curve')).toHaveAttribute("d", /^M/)

  await button(page, "Daily").click()
  await expect(button(page, "Daily")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByTestId("chart-cumulative")).toHaveCount(0)
  // 30D: 27 positive days (Dec 4..Nov 30 side) and Dec 28; the days with no events draw no bar.
  await expect(bars(page)).toHaveCount(28)

  await button(page, "Cumulative").click()
  await expect(page.getByTestId("chart-cumulative")).toBeVisible()
  await expect(page.getByTestId("chart-daily")).toHaveCount(0)
})

test("Net PnL x-axis labels never collide with Signals open at 1440, or at 390", async ({ page }) => {
  for (const [width, signals] of [[1440, true], [390, false]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await open(page, ONE)
    if (signals) await page.getByTestId("signals-toggle").click()
    const ticks = page.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: /^[A-Z][a-z]{2} \d+$/ })
    await expect(ticks.first()).toBeVisible()
    // The Signals panel slides in and the chart resizes with it: compare the settled boxes.
    await expect
      .poll(async () => {
        const boxes = await ticks.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left))
        return boxes.length > 1 && boxes.every((b, i) => i === 0 || b.left >= boxes[i - 1].right)
      })
      .toBe(true)
  }
})

test("Net PnL x-axis labels do not overlap on Daily 30D from 320 to 390", async ({ page }) => {
  for (const width of [320, 330, 340, 350, 360, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await open(page, ONE)
    await button(page, "Daily").click()
    const ticks = page.locator(".recharts-cartesian-axis-tick-value").filter({ hasText: /^[A-Z][a-z]{2} \d+$/ })
    await expect(ticks.first()).toBeVisible()
    await expect
      .poll(async () => {
        const boxes = await ticks.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left))
        return boxes.length > 1 && boxes.every((b, i) => i === 0 || b.left >= boxes[i - 1].right)
      }, { message: `labels at ${width}` })
      .toBe(true)
    if (width === 390) await expect(ticks).toHaveCount(5)
  }
})

test("range toggle changes the headline and the split; All becomes Weekly on Daily", async ({ page }) => {
  await open(page, ONE)
  await expect(net(page)).toHaveText("+$38.60")
  await expect(page.getByTestId("snapshot-funding")).toHaveText("+$41.90")
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$3.30")
  await expect(page.getByTestId("snapshot-net-label")).toHaveText("Funding − fees")

  await button(page, "7D").click()
  await expect(button(page, "7D")).toHaveAttribute("aria-pressed", "true")
  await expect(net(page)).toHaveText("−$7.40")
  await expect(page.getByTestId("snapshot-funding")).toHaveText("−$4.10")
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$3.30")

  await button(page, "All").click()
  await expect(net(page)).toHaveText("+$138.60")
  await expect(page.getByTestId("snapshot-funding")).toHaveText("+$141.90")

  await button(page, "Daily").click()
  await expect(button(page, "Weekly")).toHaveAttribute("aria-pressed", "true")
  await expect(button(page, "All")).toHaveCount(0)
  // 80 days from Oct 12 to Dec 30 group into 12 ISO weeks, all with events.
  await expect(bars(page)).toHaveCount(12)
  // Weekly grouping does not change the total.
  await expect(net(page)).toHaveText("+$138.60")
  await button(page, "Cumulative").click()
  await expect(button(page, "All")).toBeVisible()
})

test("$ / APR toggle switches every figure; APR is hidden without capital", async ({ page }) => {
  await open(page, ONE)
  await expect(button(page, "$")).toHaveAttribute("aria-pressed", "true")
  await button(page, "APR").click()
  await expect(button(page, "APR")).toHaveAttribute("aria-pressed", "true")
  // 30D: 38.60 / 1000 * 365 / 30
  await expect(net(page)).toHaveText("+46.96%")
  await expect(page.getByTestId("snapshot-net-label")).toContainText("APR")
  await expect(page.getByTestId("snapshot-funding")).toHaveText("+50.98%")
  await button(page, "7D").click()
  await expect(net(page)).toHaveText("−38.59%")
  await button(page, "$").click()
  await expect(net(page)).toHaveText("−$7.40")
})

test("no APR toggle when capital is unknown", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: noCapital })
  await page.goto(`/app/portfolio?address=${ONE}`)
  await expect(net(page)).toHaveText("+$38.60")
  await expect(button(page, "APR")).toHaveCount(0)
  await expect(button(page, "$")).toHaveCount(0)
})

test("empty state", async ({ page }) => {
  await page.goto("/app/portfolio")
  await expect(page.getByText("No wallets yet.", { exact: true })).toBeVisible()
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
  await expect(page.getByTestId("snapshot")).toHaveCount(0)
})

test("wallet tick boxes filter the totals, chart and rows, and survive a reload", async ({ page }) => {
  await open(page, ONE, TWO)
  await expect(net(page)).toHaveText("+$518.60")
  await expect(page.getByTestId("snapshot-funding")).toHaveText("+$541.90")
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$23.30")
  await legsTab(page)
  await expect(leg(page, "ETH")).toBeVisible()
  await expect(leg(page, "HYPE")).toBeVisible()
  await tab(page, "overview")
  await button(page, "Daily").click()
  await expect(bars(page)).toHaveCount(30)

  await page.getByRole("checkbox", { name: "Include Wallet 1" }).uncheck()
  await expect(net(page)).toHaveText("+$480.00")
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$20.00")
  await expect(bars(page)).toHaveCount(10)
  await legsTab(page)
  await expect(leg(page, "ETH")).toHaveCount(0)
  await expect(leg(page, "HYPE")).toBeVisible()
  // Per-strategy figure: HYPE funding 500 − fees 20.
  await leg(page, "HYPE").click()
  await expect(page.getByTestId("pf-d-net")).toHaveText("+$480.00")

  await page.reload()
  await expect(page.getByRole("checkbox", { name: "Include Wallet 1" })).not.toBeChecked()
  await tab(page, "overview")
  await expect(net(page)).toHaveText("+$480.00")

  await page.getByRole("checkbox", { name: "Include Wallet 1" }).check()
  await page.getByRole("checkbox", { name: "Include Wallet 2" }).uncheck()
  await expect(net(page)).toHaveText("+$38.60")
  await legsTab(page)
  await expect(leg(page, "HYPE")).toHaveCount(0)
  await leg(page, "ETH").click()
  await expect(page.getByTestId("pf-d-net")).toHaveText("+$38.60")
})

test("missing data shows a dash with the tooltip, never $0", async ({ page }) => {
  await open(page, ONE)
  const lending = page.getByTestId("snapshot-lending")
  await expect(lending).toHaveText("—")
  await expect(lending).toHaveAttribute("title", TIP)
  await expect(page.getByTestId("snapshot-split")).toContainText("Lending —")
  // Net PnL does not include lending: it is funding − fees only.
  await expect(net(page)).toHaveText("+$38.60")
})

test("a failed userFunding makes the headline a dash, not $0", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: { ...perUser[ONE], userFunding: "fail" } })
  await page.goto(`/app/portfolio?address=${ONE}`)
  await expect(page.getByRole("alert")).toContainText("HTTP 500")
  await expect(net(page)).toHaveText("—")
  await expect(page.getByTestId("snapshot-funding")).toHaveText("—")
  await expect(page.getByTestId("snapshot-fees")).toHaveText("—")
  await expect(page.getByTestId("snapshot-chart-unavailable")).toBeVisible()
  // The positions themselves still loaded.
  await expect(page.getByTestId("stat-account-value")).toHaveText("$1,000.00")
  await expect(net(page)).not.toContainText("$0")
  await legsTab(page)
  await leg(page, "ETH").click()
  await expect(page.getByTestId("pf-d-net")).toHaveText("—")
})

test("a failed history on one ticked address makes the whole selection a dash", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: perUser[ONE], [TWO]: { ...perUser[TWO], userFills: "fail" } })
  await page.goto(`/app/portfolio?address=${ONE}`)
  await page.getByLabel("Wallet address").fill(TWO)
  await page.getByRole("button", { name: "Add" }).click()
  await expect(page.getByRole("alert")).toContainText("HTTP 500")
  await expect(net(page)).toHaveText("—")
  await page.getByRole("checkbox", { name: "Include Wallet 2" }).uncheck()
  await expect(net(page)).toHaveText("+$38.60")
})

test("hovering a daily bar shows date, net and the split", async ({ page }) => {
  await open(page, ONE)
  await button(page, "Daily").click()
  // ONE has 27 positive days, then Dec 28 as the 28th (last) bar: negative, in the muted colour.
  const bar = bars(page).nth(27)
  await expect(bar).toHaveAttribute("fill", "var(--color-snapshot-leg-dim)")
  await bar.hover()
  await expect(page.getByTestId("chart-tooltip")).toHaveText("Dec 28 · −$15.40 · Funding −$12.10, Fees −$3.30")
  await bars(page).nth(0).hover()
  await expect(page.getByTestId("chart-tooltip")).toHaveText("Dec 1 · +$2.00 · Funding +$2.00, Fees $0.00")
})

test("390px: one column, no sidebar, toggles on one row, 120px chart, labels every 7 days", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, ONE)
  await expect(net(page)).toHaveText("+$38.60")
  const main = await page.locator("main").boundingBox()
  expect(main!.width).toBeGreaterThanOrEqual(340)
  await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  const type = await page.getByRole("group", { name: "Chart type" }).boundingBox()
  const unit = await page.getByRole("group", { name: "Unit" }).boundingBox()
  expect(Math.abs(type!.y - unit!.y)).toBeLessThanOrEqual(4)
  expect(type!.x).toBeLessThan(unit!.x)
  const headline = await net(page).boundingBox()
  expect(type!.y).toBeGreaterThan(headline!.y)

  const chart = await page.getByTestId("chart-cumulative").boundingBox()
  expect(chart!.height).toBe(120)
  await button(page, "Daily").click()
  // Every day is plotted; labels sit on every 7th day, and the final day is labelled (Dec 29 is dropped so it does not overlap Dec 30).
  const dates = page.locator('[data-testid="chart-daily"] text').filter({ hasText: /^[A-Z][a-z]{2} \d+$/ })
  await expect(dates).toHaveText(["Dec 1", "Dec 8", "Dec 15", "Dec 22", "Dec 30"])
  const chartBox = await page.getByTestId("chart-daily").boundingBox()
  const lastBox = await dates.last().boundingBox()
  expect(lastBox!.x + lastBox!.width).toBeLessThanOrEqual(chartBox!.x + chartBox!.width + 1)
  await expect(bars(page)).toHaveCount(28)
})

test("1440px: 160px chart, chart type left, range and unit toggles on one row on the right", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, ONE)
  await expect(page.getByRole("link", { name: "Midbook home" })).toBeVisible()
  const chart = await page.getByTestId("chart-cumulative").boundingBox()
  expect(chart!.height).toBe(160)
  const type = await page.getByRole("group", { name: "Chart type" }).boundingBox()
  const range = await page.getByRole("group", { name: "Range" }).boundingBox()
  const unit = await page.getByRole("group", { name: "Unit" }).boundingBox()
  // One row: chart type on the left, then range, then unit, all on the same line.
  expect(Math.abs(type!.y - range!.y)).toBeLessThanOrEqual(4)
  expect(Math.abs(type!.y - unit!.y)).toBeLessThanOrEqual(4)
  expect(range!.x).toBeGreaterThan(type!.x + type!.width)
  expect(unit!.x).toBeGreaterThanOrEqual(range!.x + range!.width)
})

test("demo view: Demo data chip, populated series, no info API calls", async ({ page }) => {
  const calls: string[] = []
  await page.route("https://api.hyperliquid.xyz/info", (route) => {
    calls.push(route.request().url())
    return route.abort()
  })
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("data-source-badge")).toHaveText("Demo data")
  await expect(page.getByTestId("data-source-badge")).toHaveCount(1)
  await expect(net(page)).toHaveText(/^[+−]\$\d/)
  await expect(page.locator('[data-testid="chart-cumulative"] path.recharts-area-curve')).toHaveAttribute("d", /^M/)
  await button(page, "Daily").click()
  expect(await bars(page).count()).toBeGreaterThan(20)
  await button(page, "All").click()
  await expect(button(page, "Weekly")).toBeVisible()
  expect(calls).toEqual([])
})

test("2000 fills in one call are not a clip, and fees paid in another token are flagged", async ({ page }) => {
  // One fill per minute spans Dec 20 and Dec 21; the HYPE fill is the newest. A full page of 2000 is not a limit.
  const fills = Array.from({ length: 2000 }, (_, i) => ({ time: Date.parse("2026-12-20T10:00:00Z") + i * 60_000, coin: "ETH", fee: "0.01", feeToken: i === 1999 ? "HYPE" : "USDC", tid: i }))
  await mockInfo(page, defaults, { [ONE]: { ...perUser[ONE], userFillsByTime: fills } })
  await page.goto(`/app/portfolio?address=${ONE}`)
  await button(page, "All").click()
  await expect(page.getByTestId("snapshot-notes")).toContainText("Some fills paid fees in another token and are not counted.")
  await expect(page.getByTestId("snapshot-notes")).not.toContainText("History starts")
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  await button(page, "30D").click()
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  await expect(page.getByTestId("snapshot-notes")).toContainText("Some fills paid fees in another token")
  // 1999 USDC fills at $0.01 are all counted now, including the Dec 20 ones the 2000-fill clip had dropped.
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$19.99")
})

test("a funding page cap on All drops the OLDEST days; 7D and 30D stay complete and the recent days are kept", async ({ page }) => {
  const calls = await mockInfo(page, defaults, { [THREE]: cappedUser })
  await page.goto(`/app/portfolio?address=${THREE}`)
  // 30D (default) starts 30 days back, far from the old rows: all 30 recent days.
  await expect(net(page)).toHaveText("+$60.00")
  await expect(page.getByTestId("snapshot-notes")).toHaveCount(0)
  await button(page, "7D").click()
  await expect(net(page)).toHaveText("+$14.00")
  // A complete 30D covers 7D: no new request.
  const before = calls.filter((c) => c === "userFunding").length
  await page.waitForTimeout(300)
  expect(calls.filter((c) => c === "userFunding").length).toBe(before)

  await button(page, "All").click()
  await expect(page.getByTestId("snapshot-notes")).toContainText("Oldest funding days are missing (page limit). Showing from")
  await expect(page.getByTestId("snapshot-notes")).not.toContainText("newest")
  // All keeps the recent 40 days (the old rows are worth $0): 40 x $2.00.
  await expect(net(page)).toHaveText("+$80.00")
  // Back to 30D and 7D: the numbers are the same complete ones.
  await button(page, "30D").click()
  await expect(net(page)).toHaveText("+$60.00")
})

test("a busy wallet's 10000 fills are all counted, with no false 10000 clip", async ({ page }) => {
  await mockInfo(page, defaults, { [FOUR]: busyUser })
  await page.goto(`/app/portfolio?address=${FOUR}`)
  // 10,000 fills at $0.01 from Dec 26: a finished walk is not treated as capped, so the window
  // starts at the range start and every fill is counted. No "limited by available history" note.
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$100.00")
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  await expect(page.getByTestId("snapshot-notes")).toHaveCount(0)
  await button(page, "7D").click()
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$100.00")
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  await button(page, "All").click()
  await expect(page.getByTestId("snapshot-fees")).toHaveText("−$100.00")
  await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  await expect(page.getByTestId("snapshot-notes")).toHaveCount(0)
})

test("an unclipped young account is not described as limited", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto(`/app/portfolio?address=${TWO}`)
  await expect(net(page)).toHaveText("+$480.00")
  for (const r of ["7D", "30D", "All"]) {
    await button(page, r).click()
    await expect(page.getByTestId("snapshot-limited")).toHaveCount(0)
  }
  await expect(page.getByTestId("snapshot-notes")).toHaveCount(0)
})

test("a lone perp is not a hedge group, so Hedge groups says so and gives it no status", async ({ page }) => {
  await open(page, ONE)
  await tab(page, "positions")
  await expect(page.getByText("No spot + perp short pairs.")).toBeVisible()
  await expect(page.getByTestId("status-ETH")).toHaveCount(0)
})

test("the Daily chart labels the $0 baseline as $0", async ({ page }) => {
  await open(page, ONE)
  await button(page, "Daily").click()
  const labels = page.locator('[data-testid="chart-daily"] text')
  await expect(labels.filter({ hasText: /^\$0$/ })).toHaveCount(1)
  // +$2.00 is too close to $0 to label (it would overlap), so the ticks are the min and $0, and none reads $0.00.
  await expect(labels.filter({ hasText: /^[−$\d.]+$/ }).filter({ hasText: "$" })).toHaveText(["−$15.40", "$0"])
})
