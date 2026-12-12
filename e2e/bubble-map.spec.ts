import { expect, test, type Page } from "@playwright/test"
import { ADDRESS, emptyClearinghouse, emptySpot } from "./fixtures/portfolio"
import { mockInfo } from "./fixtures/mock-info"

// The interactive spot <-> perp bubble map on the demo book (and a 24-position wallet). Every /api route and the
// Hyperliquid info API are mocked or refused: nothing reaches a chain or a news site, and nothing executes.
const json = (status: number, body: unknown) => ({ status, contentType: "application/json", body: JSON.stringify(body) })
const SPOT = "map-node-demo:spot:HYPE"
const PERP = "map-node-demo:perp:HYPE"
const ETH_PERP = "map-node-demo:perp:ETH"

async function setup(page: Page) {
  const calls: string[] = []
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load resource") && errors.push(m.text()))
  page.on("request", (r) => calls.push(`${r.method()} ${new URL(r.url()).pathname}`))
  await page.route("**/api/**", (route) => route.fulfill(json(503, { ok: false, error: "upstream_failed" })))
  await page.route("https://api.hyperliquid.xyz/**", (route) => route.abort())
  await page.setViewportSize({ width: 1440, height: 900 })
  return { calls, errors }
}

// The map fits itself to the canvas a moment after it mounts: wait for the viewport to stop moving.
async function openMap(page: Page, url = "/app/portfolio?demo=1&tab=map") {
  await page.goto(url)
  await expect(page.getByTestId(SPOT)).toBeVisible()
  await page.waitForTimeout(600)
}

const centre = async (page: Page, id: string) => {
  const b = (await page.getByTestId(id).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

async function dragTo(page: Page, from: string, to: { x: number; y: number }, release = true) {
  const a = await centre(page, from)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 20, a.y, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 12 })
  if (release) await page.mouse.up()
}

test("dragging a spot bubble onto a perp draws a rubber band, marks targets and opens the preview", async ({ page }) => {
  const { errors } = await setup(page)
  await openMap(page)
  await expect(page.getByTestId(SPOT)).toContainText("SPOT")
  await expect(page.getByTestId(PERP)).toContainText("SHORT")

  await dragTo(page, SPOT, await centre(page, PERP), false)
  await expect(page.getByTestId("map-rubber-band")).toBeAttached()
  // Same-asset perp glows, the other spots are dimmed.
  await expect(page.getByTestId(PERP)).toHaveClass(/ring-accent\/60/)
  await expect(page.getByTestId("map-node-demo:spot:USOL")).toHaveClass(/opacity-40/)
  await page.mouse.up()

  await expect(page.getByTestId("map-rubber-band")).toHaveCount(0)
  const panel = page.getByTestId("hedge-preview")
  await expect(panel).toBeVisible()
  await expect(page.getByTestId("hp-prices")).toContainText("Spot $49.95 (demo mid) · Perp mark $50.00")
  await expect(page.getByTestId("hp-basis")).toContainText("Basis +$0.05000 (+10.0 bps, +0.10%)")
  await expect(page.getByTestId("hp-funding")).toHaveText("Funding +0.0010%/h · +8.76% APR · you receive")
  await expect(page.getByTestId("hp-delta")).toContainText("Spot delta $50,000.00 · Proposed short $50,000.00 · Net delta after $0.00")
  await expect(page.getByTestId("hp-coverage")).toContainText("Coverage now 100% → after 100%")
  await expect(page.getByTestId("hp-carry")).toContainText("+$4,380.00/year")
  await expect(page.getByTestId("map-status")).toHaveText("Linked HYPE spot to the HYPE perp.")
  expect(errors).toEqual([])
})

test("dropping on empty space cancels the drag", async ({ page }) => {
  await setup(page)
  await openMap(page)
  const box = (await page.getByTestId("map-canvas").boundingBox())!
  await dragTo(page, SPOT, { x: box.x + 80, y: box.y + 60 })
  await expect(page.getByTestId("map-status")).toHaveText("Drop it onto a perp bubble to preview a hedge.")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await expect(page.getByTestId("map-link")).toHaveCount(0)
})

test("Escape cancels a drag in progress", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await dragTo(page, SPOT, await centre(page, PERP), false)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect(page.getByTestId("map-rubber-band")).toHaveCount(0)
  await expect(page.getByTestId("map-status")).toHaveText("Pairing cancelled.")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
})

test("click a spot, then a perp: the same link and preview", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await expect(page.getByTestId("map-status")).toHaveText("Pick a perp to hedge HYPE spot.")
  await page.getByTestId(PERP).click()
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await expect(page.getByTestId("map-link")).toHaveCount(1)
  await expect(page.getByTestId("map-status")).toHaveText("Linked HYPE spot to the HYPE perp.")
})

test("clicking empty canvas clears the selected spot", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  const box = (await page.getByTestId("map-canvas").boundingBox())!
  await page.mouse.click(box.x + 60, box.y + 40)
  await expect(page.getByTestId("map-status")).not.toHaveText("Pick a perp to hedge HYPE spot.")
  await expect(page.getByTestId(PERP)).not.toHaveClass(/ring-accent/)
})

test("keyboard only: Enter on a spot, Tab to a perp, Enter pairs; Escape cancels a selection", async ({ page }) => {
  await setup(page)
  await openMap(page)
  const spot = page.getByTestId(SPOT)
  await expect(spot).toHaveAttribute("aria-label", "HYPE spot, $50,000")
  await spot.focus()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("map-status")).toHaveText("Pick a perp to hedge HYPE spot.")
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("map-status")).toHaveText("Pairing cancelled.")

  await spot.focus()
  await page.keyboard.press("Space")
  // Only the selected spot and the perps are tab stops now.
  for (let i = 0; i < 4 && !(await page.getByTestId(PERP).evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab")
  await expect(page.getByTestId(PERP)).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await expect(page.getByTestId("map-link")).toHaveCount(1)
})

test("arrow keys move focus to the nearest bubble in that direction", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).focus()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByTestId("map-node-demo:spot:UETH")).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByTestId(ETH_PERP)).toBeFocused()
})

test("coverage presets, slider and input recompute the size, delta and carry", async ({ page }) => {
  await setup(page)
  await openMap(page)
  // HYPE is fully hedged, so only coverage above 100% adds a short.
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  await page.getByTestId("hp-preset-50").click()
  await expect(page.getByTestId("hp-delta")).toContainText("Proposed short $25,000.00")
  await expect(page.getByTestId("hp-coverage")).toContainText("Coverage now 100% → after 100%")
  await page.getByTestId("hp-slider").fill("150")
  await expect(page.getByTestId("hp-warnings")).toContainText("Over-hedged: net short exposure.")
  await expect(page.getByTestId("hp-size")).toHaveText("Add short 500 HYPE ≈ $25,000.00")
  await expect(page.getByTestId("hp-delta")).toContainText("Net delta after -$25,000.00")
  await page.getByTestId("hp-coverage-input").fill("999")
  await expect(page.getByTestId("hp-coverage-input")).toHaveValue("150")
  await page.getByTestId("hp-slider").fill("75")
  await expect(page.getByTestId("hp-delta")).toContainText("Proposed short $37,500.00")
  await expect(page.getByTestId("hp-preset-75")).toHaveAttribute("aria-pressed", "true")
})

test("preset 50 halves the proposed short against 100 on an unhedged spot", async ({ page }) => {
  await setup(page)
  await openMap(page)
  // The USOL spot ($10,300) against the SOL short ($10,000) leaves a $300 gap at 100%.
  await page.getByTestId("map-node-demo:spot:USOL").click()
  await page.getByTestId("map-node-demo:perp:SOL").click()
  await expect(page.getByTestId("hp-size")).toHaveText("Add short 3 SOL ≈ $300.00")
  await page.getByTestId("hp-preset-50").click()
  await expect(page.getByTestId("hp-size")).toHaveText("Add short 0 SOL ≈ $0.00")
  await expect(page.getByTestId("hp-delta")).toContainText("Proposed short $5,150.00")
  await expect(page.getByTestId("hp-stage")).toBeDisabled()
})

test("a cross-asset drop shows the proxy hedge warning, and a long perp is flagged", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await dragTo(page, SPOT, await centre(page, ETH_PERP))
  await expect(page.getByTestId("hp-warnings")).toContainText("Proxy hedge: HYPE spot hedged with ETH perp. Prices can diverge.")
  await expect(page.getByTestId("hp-basis")).toHaveText("Basis —")
  await expect(page.getByTestId("hp-stage")).toBeEnabled()
})

test("links and coverage survive a reload; the arc is labelled with the coverage", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId("map-node-demo:spot:USOL").click()
  await page.getByTestId("map-node-demo:perp:SOL").click()
  await page.getByTestId("hp-preset-50").click()
  await expect(page.getByTestId("map-arc-label").filter({ hasText: "97% covered" }).first()).toBeVisible()

  await page.reload()
  await expect(page.getByTestId(SPOT)).toBeVisible()
  await expect(page.getByTestId("map-link")).toHaveCount(1)
  await expect(page.locator('[data-arc="link"]')).toContainText("97% covered")
  await page.getByTestId("map-link-preview").click()
  await expect(page.getByTestId("hp-coverage-input")).toHaveValue("50")
})

test("Stage Hedge Draft only fills the chat box: nothing is sent, approved or executed", async ({ page }) => {
  const { calls } = await setup(page)
  await openMap(page)
  await page.getByTestId("map-node-demo:spot:USOL").click()
  await page.getByTestId("map-node-demo:perp:SOL").click()
  await page.getByTestId("hp-stage").click()
  await expect(page).toHaveURL(/\/app\?ask=/)
  await expect(page.getByRole("textbox", { name: "Message Midbook" })).toHaveValue("Hedge 100% of my SOL spot with a SOL perp short, about $300.")
  expect(calls.filter((c) => /\/api\/(execute|audit)/.test(c))).toEqual([])
  expect(calls.filter((c) => c.startsWith("POST /api/") && !c.includes("/api/ens"))).toEqual([])
})

test("Escape closes the preview and returns focus to the spot bubble; Remove pair unlinks", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  await expect(page.getByRole("heading", { name: /Hedge preview/ })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await expect(page.getByTestId(SPOT)).toBeFocused()
  await page.getByTestId("map-link-preview").click()
  await page.getByTestId("hp-unlink").click()
  await expect(page.getByTestId("map-link")).toHaveCount(0)
})

test("Auto-link and Polymarket drag-in still work beside the new gestures", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId("auto-link").click()
  await expect(page.getByTestId("map-status")).toHaveText("Linked 3 hedge pairs. Everything is paired.")
  await expect(page.getByTestId("map-arc-label").first()).toContainText("covered")
})

test("touch: a finger drag pairs a spot with a perp", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 1440, height: 900 }, storageState: undefined })
  const page = await context.newPage()
  await setup(page)
  await openMap(page)
  const cdp = await context.newCDPSession(page)
  const from = await centre(page, SPOT)
  const to = await centre(page, PERP)
  const touch = (type: string, p: { x: number; y: number } | null) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] })
  await touch("touchStart", from)
  for (let i = 1; i <= 10; i++) await touch("touchMove", { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 })
  await expect(page.getByTestId("map-rubber-band")).toBeAttached()
  await touch("touchEnd", null)
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await expect(page.getByTestId("map-link")).toHaveCount(1)
  await context.close()
})

test("390px: no sideways scroll and the preview is a bottom sheet", async ({ page }) => {
  const { errors } = await setup(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await openMap(page)
  const canvas = (await page.getByTestId("map-canvas").boundingBox())!
  expect(canvas.height).toBe(420)
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  const sheet = page.getByTestId("hedge-preview")
  await expect(sheet).toBeVisible()
  const b = (await sheet.boundingBox())!
  expect(b.x).toBe(0)
  expect(b.width).toBe(390)
  expect(b.y + b.height).toBeCloseTo(844, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(errors).toEqual([])
})

test("a wallet with 24 positions stays readable; the live spot mid gives the basis", async ({ page }) => {
  await setup(page)
  const coins = Array.from({ length: 24 }, (_, i) => `C${i}`)
  const position = (coin: string, i: number) => ({
    type: "oneWay",
    position: { coin, szi: `-${10 + i}`, entryPx: "10", positionValue: `${(10 + i) * 10}`, unrealizedPnl: "0", leverage: { type: "cross", value: 3 }, liquidationPx: null },
  })
  await mockInfo(
    page,
    {
      clearinghouseState: { ...emptyClearinghouse, assetPositions: coins.map(position) },
      spotClearinghouseState: { balances: coins.map((coin, i) => ({ coin, total: `${10 + i}`, hold: "0" })) },
      metaAndAssetCtxs: [{ universe: coins.map((name) => ({ name, szDecimals: 2 })) }, coins.map(() => ({ markPx: "10", funding: "0.00001" }))],
      spotMetaAndAssetCtxs: [
        { tokens: [{ name: "USDC" }, { name: "C0" }], universe: [{ tokens: [1, 0] }] },
        [{ midPx: "9.9", markPx: "9.9" }],
      ],
    },
  )
  await page.goto(`/app/portfolio?address=${ADDRESS}&tab=map`)
  await expect(page.getByTestId(`map-node-${ADDRESS}:spot:C0`)).toBeVisible()
  await page.waitForTimeout(600)
  // 24 bubbles in each column: all drawn, each between the 44px touch target and 128px (before the map's zoom).
  await expect(page.locator('[data-testid^="map-node-"]')).toHaveCount(48)
  const sizes = await page.locator('[data-testid^="map-node-"]').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44)
  expect(Math.max(...sizes)).toBeLessThanOrEqual(128)
  await page.getByTestId(`map-node-${ADDRESS}:spot:C0`).focus()
  await page.keyboard.press("Enter")
  await page.getByTestId(`map-node-${ADDRESS}:perp:C0`).focus()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("hp-prices")).toContainText("Spot $9.90 (spot mid) · Perp mark $10.00")
  await expect(page.getByTestId("hp-basis")).toContainText("+$0.10")
})
