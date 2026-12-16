import { expect, test, type Page } from "@playwright/test"
import { ADDRESS, emptyClearinghouse } from "./fixtures/portfolio"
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

// Rendered font size of the bubble labels: their CSS size times the map's zoom.
const minLabelPx = (page: Page) =>
  page.evaluate(() => {
    const zoom = new DOMMatrix(getComputedStyle(document.querySelector(".react-flow__viewport")!).transform).a
    return Math.min(...[...document.querySelectorAll("[data-label]")].map((e) => parseFloat(getComputedStyle(e).fontSize) * zoom))
  })

const openPairs = (page: Page) => page.getByRole("button", { name: /^Pairs/ }).click()

async function dragTo(page: Page, from: string, to: { x: number; y: number }, release = true) {
  const a = await centre(page, from)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(a.x + 20, a.y, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 12 })
  if (release) await page.mouse.up()
}

test("on load the canvas is full-bleed with no drawer, no React Flow branding and no white controls", async ({ page }) => {
  const { errors } = await setup(page)
  await openMap(page)
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await expect(page.getByTestId("hedge-preview-empty")).toHaveCount(0)
  await expect(page.locator(".react-flow__controls")).toHaveCount(0)
  const canvas = (await page.getByTestId("map-canvas").boundingBox())!
  const nav = (await page.getByRole("navigation", { name: "Portfolio sections" }).boundingBox())!
  expect(canvas.width).toBeGreaterThanOrEqual(nav.width * 0.9)
  expect(canvas.height).toBeGreaterThanOrEqual(900 - (nav.y + nav.height) - 60)
  // Bubbles are readable at the fitted zoom.
  expect(await minLabelPx(page)).toBeGreaterThanOrEqual(12)
  const sizes = await page.locator('[data-testid^="map-node-"]').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(72)
  // A healthy pair carries no status colour: only the drifting ETH and SOL arcs do.
  await expect(page.getByTestId("map-arc-demo:spot:HYPE")).not.toHaveAttribute("data-drifted")
  await expect(page.getByTestId("map-arc-demo:perp:HYPE")).not.toHaveAttribute("data-drifted")
  await expect(page.getByTestId("map-arc-demo:spot:UETH")).toHaveAttribute("data-drifted", "true")
  await expect(page.getByTestId("map-status")).toHaveText("Drag a spot onto a perp to preview a hedge.")
  // React Flow's attribution is present, but quiet: muted text on no background, not a white box.
  const attribution = page.locator(".react-flow__attribution")
  await expect(attribution).toHaveCount(1)
  await expect(attribution).toContainText("React Flow")
  await expect(attribution).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  const rgb = (await attribution.evaluate((e) => getComputedStyle(e).color)).match(/\d+(\.\d+)?/g)!.map(Number)
  expect(Math.max(rgb[0], rgb[1], rgb[2])).toBeLessThan(180)
  expect(errors.filter((e) => /pro|licen[sc]e|attribution/i.test(e))).toEqual([])
  expect(errors).toEqual([])
})

test("dragging a spot onto a perp draws a rubber band, marks the target and opens the drawer", async ({ page }) => {
  const { errors } = await setup(page)
  await openMap(page)
  await expect(page.getByTestId(SPOT)).toContainText("SPOT")
  await expect(page.getByTestId(PERP)).toContainText("SHORT")

  await dragTo(page, SPOT, await centre(page, PERP), false)
  await expect(page.getByTestId("map-rubber-band")).toBeAttached()
  // The hovered perp pulses, the other spots are dimmed.
  await expect(page.getByTestId(PERP)).toHaveAttribute("data-state", "hot")
  await expect(page.getByTestId("map-node-demo:spot:USOL")).toHaveClass(/opacity-40/)
  await page.mouse.up()

  await expect(page.getByTestId("map-rubber-band")).toHaveCount(0)
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await expect(page.getByTestId("hp-spot-mid")).toContainText("$49.95")
  await expect(page.getByTestId("hp-perp-mark")).toContainText("$50.00")
  await expect(page.getByTestId("hp-basis")).toContainText("+$0.05000 · +10.0 bps")
  await expect(page.getByTestId("hp-funding")).toContainText("+8.76% APR")
  await expect(page.getByTestId("hp-funding")).toContainText("you receive")
  await expect(page.getByTestId("map-status")).toHaveText("Linked HYPE spot to the HYPE perp.")
  expect(errors).toEqual([])
})

test("dropping a spot on another spot shakes it with a tooltip and pairs nothing", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await dragTo(page, SPOT, await centre(page, "map-node-demo:spot:USOL"), false)
  await expect(page.getByTestId("map-node-demo:spot:USOL")).toHaveAttribute("data-state", "invalid")
  await expect(page.getByTestId("map-invalid-tip")).toHaveText("Can't pair two longs")
  await page.mouse.up()
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await openPairs(page)
  await expect(page.getByTestId("map-link")).toHaveCount(0)
})

test("dropping on empty space cancels the drag", async ({ page }) => {
  await setup(page)
  await openMap(page)
  const box = (await page.getByTestId("map-canvas").boundingBox())!
  await dragTo(page, SPOT, { x: box.x + 80, y: box.y + 100 })
  await expect(page.getByTestId("map-status")).toHaveText("Drop it onto a perp bubble to preview a hedge.")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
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

test("click a spot, then a perp: the same link and drawer", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await expect(page.getByTestId("map-status")).toHaveText("Pick a perp to hedge HYPE spot.")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await page.getByTestId(PERP).click()
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await expect(page.getByTestId("map-status")).toHaveText("Linked HYPE spot to the HYPE perp.")
  await openPairs(page)
  await expect(page.getByTestId("map-link")).toHaveCount(1)
})

test("clicking empty canvas clears the selected spot", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await expect(page.getByTestId(PERP)).toHaveAttribute("data-state", "target")
  const box = (await page.getByTestId("map-canvas").boundingBox())!
  await page.mouse.click(box.x + 60, box.y + 100)
  await expect(page.getByTestId(PERP)).not.toHaveAttribute("data-state", "target")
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
  await openPairs(page)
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

test("the toolbar pairs without a pointer and the drawer opens on the link", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByRole("button", { name: "Add pair" }).click()
  await page.getByTestId("link-spot").selectOption("demo:spot:USOL")
  await page.getByTestId("link-target").selectOption("demo:perp:SOL")
  await page.getByTestId("link-submit").click()
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
  await page.keyboard.press("Escape")
  await openPairs(page)
  await expect(page.getByTestId("map-link-stats")).toHaveText("net exposure $300.00 · drift +2.91% (over 2%)")
})

test("HYPE is already fully hedged: a calm state and a disabled Fully hedged button", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  await expect(page.getByTestId("hp-at-target")).toHaveText("Already fully hedged at 100%.")
  await expect(page.getByTestId("hp-stage")).toBeDisabled()
  await expect(page.getByTestId("hp-stage")).toHaveText("Fully hedged")
  await expect(page.getByTestId("hedge-preview")).not.toContainText("Add short")
  await expect(page.getByTestId("hedge-preview")).not.toContainText("Stage Hedge Draft")
  // A lower target changes nothing: it is still hedged.
  await page.getByTestId("hp-preset-50").click()
  await expect(page.getByTestId("hp-stage")).toHaveText("Fully hedged")
})

test("coverage: presets, a snapping slider and a custom input recompute the order and carry", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  await expect(page.getByTestId("hp-coverage")).toContainText("100% → 100%")
  await expect(page.getByTestId("hp-coverage-input")).toHaveCount(0)
  await page.getByTestId("hp-slider").fill("150")
  await expect(page.getByTestId("hp-warnings")).toContainText("Over-hedged: net short exposure.")
  await expect(page.getByTestId("hp-size")).toHaveText("Sell 500 HYPE perp · ≈ $25,000 notional")
  await expect(page.getByTestId("hp-carry")).toContainText("+$6,570/yr")
  await expect(page.getByTestId("hp-delta-after")).toHaveText("-$25,000")
  await expect(page.getByTestId("hp-stage")).toHaveText("Draft hedge")
  // The slider snaps to 5%.
  await page.getByTestId("hp-slider").fill("77")
  await expect(page.getByTestId("hp-slider")).toHaveValue("75")
  await expect(page.getByTestId("hp-preset-75")).toHaveAttribute("aria-pressed", "true")
  await page.getByTestId("hp-slider").fill("60")
  await expect(page.getByTestId("hp-preset-custom")).toHaveAttribute("aria-pressed", "true")
  await page.getByTestId("hp-preset-custom").click()
  await expect(page.getByTestId("hp-preset-custom")).toHaveAttribute("aria-pressed", "true")
  await page.getByTestId("hp-coverage-input").fill("999")
  await expect(page.getByTestId("hp-coverage-input")).toHaveValue("150")
  await page.getByTestId("hp-preset-75").click()
  await expect(page.getByTestId("hp-preset-75")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByTestId("hp-slider")).toHaveValue("75")
})

test("a target under the current coverage has nothing to add", async ({ page }) => {
  await setup(page)
  await openMap(page)
  // The USOL spot ($10,300) against the SOL short ($10,000) leaves a $300 gap at 100%.
  await page.getByTestId("map-node-demo:spot:USOL").click()
  await page.getByTestId("map-node-demo:perp:SOL").click()
  await expect(page.getByTestId("hp-size")).toHaveText("Sell 3 SOL perp · ≈ $300 notional")
  await expect(page.getByTestId("hp-delta-before")).toHaveText("+$300")
  await expect(page.getByTestId("hp-delta-after")).toHaveText("$0")
  await page.getByTestId("hp-preset-50").click()
  await expect(page.getByTestId("hp-at-target")).toHaveText("Already at 97%, above this target.")
  await expect(page.getByTestId("hp-stage")).toBeDisabled()
  await expect(page.getByTestId("hedge-preview")).not.toContainText("Add short")
})

test("a cross-asset drop shows the proxy hedge warning and no basis", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await dragTo(page, SPOT, await centre(page, ETH_PERP))
  await expect(page.getByTestId("hp-warnings")).toContainText("Proxy hedge: HYPE spot hedged with ETH perp. Prices can diverge.")
  await expect(page.getByTestId("hp-basis")).toContainText("—")
  await expect(page.getByTestId("hp-stage")).toBeEnabled()
})

test("the drifting ETH pair: a status chip, then drift and net delta go to zero", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId("map-node-demo:spot:UETH").click()
  await page.getByTestId(ETH_PERP).click()
  const drawer = page.getByTestId("hedge-preview")
  await expect(drawer).toContainText("Drifting")
  await expect(page.getByTestId("hp-delta-before")).toHaveText("+$9,000")
  await expect(page.getByTestId("hp-delta-after")).toHaveText("$0")
  await expect(page.getByTestId("hp-size")).toHaveText("Sell 3 ETH perp · ≈ $9,000 notional")
  await expect(page.getByTestId("hp-stage")).toHaveText("Draft hedge")
  await expect(page.getByTestId("hp-stage")).toHaveCSS("background-color", "rgb(110, 139, 255)")
  await expect(drawer).toContainText("in the app or Telegram")
  await expect(drawer).not.toContainText("right panel")
})

test("links and coverage survive a reload; the edge pill shows the coverage and the drift", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId("map-node-demo:spot:USOL").click()
  await page.getByTestId("map-node-demo:perp:SOL").click()
  await page.getByTestId("hp-preset-50").click()
  await expect(page.locator('[data-arc="link"]')).toHaveText("97% · △ 3% under")

  await page.reload()
  await expect(page.getByTestId(SPOT)).toBeVisible()
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await expect(page.locator('[data-arc="link"]')).toHaveText("97% · △ 3% under")
  await openPairs(page)
  await expect(page.getByTestId("map-link")).toHaveCount(1)
  await page.getByTestId("map-link-preview").click()
  await expect(page.getByTestId("hp-preset-50")).toHaveAttribute("aria-pressed", "true")
  // The how-to line stays away once a hedge has been linked.
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("map-status")).toBeHidden()
})

test("clicking a linked edge pill opens its drawer", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId("map-node-demo:spot:USOL").click()
  await page.getByTestId("map-node-demo:perp:SOL").click()
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await page.locator('[data-arc="link"]').getByRole("button").click()
  await expect(page.getByTestId("hedge-preview")).toBeVisible()
})

test("Draft hedge only fills the chat box: nothing is sent, approved or executed", async ({ page }) => {
  const { calls } = await setup(page)
  await openMap(page)
  await page.getByTestId("map-node-demo:spot:UETH").click()
  await page.getByTestId(ETH_PERP).click()
  await page.getByTestId("hp-stage").click()
  await expect(page).toHaveURL(/\/app\?ask=/)
  await expect(page.getByRole("textbox", { name: "Message Midbook" })).toHaveValue("Hedge 100% of my ETH spot with a ETH perp short, about $9,000.")
  expect(calls.filter((c) => /\/api\/(execute|audit)/.test(c))).toEqual([])
  expect(calls.filter((c) => c.startsWith("POST /api/") && !c.includes("/api/ens"))).toEqual([])
})

test("Escape closes the drawer and returns focus to the spot bubble; Remove pair unlinks", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await page.getByTestId(SPOT).click()
  await page.getByTestId(PERP).click()
  await expect(page.getByRole("heading", { name: /HYPE spot ↔ HYPE perp/ })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await expect(page.getByTestId(SPOT)).toBeFocused()
  await openPairs(page)
  await page.getByTestId("map-link-preview").click()
  await page.getByTestId("hp-unlink").click()
  await expect(page.getByTestId("hedge-preview")).toHaveCount(0)
  await openPairs(page)
  await expect(page.getByTestId("map-link")).toHaveCount(0)
})

test("Auto-link: a new link marches for 3 s and then rests; the provenance toggle hides the rail", async ({ page }) => {
  await setup(page)
  await openMap(page)
  await expect(page.locator(".react-flow__node-box")).toHaveCount(3)
  await page.getByTestId("auto-link").click()
  await expect(page.getByTestId("map-status")).toHaveText("Linked 3 hedge pairs. Everything is paired.")
  await expect(page.getByTestId("map-march")).toHaveCount(3)
  await expect(page.getByTestId("map-march")).toHaveCount(0, { timeout: 5000 })
  await expect(page.getByTestId("map-arc-label").first()).toContainText("%")
  await page.getByTestId("map-provenance-toggle").click()
  await expect(page.locator(".react-flow__node-box")).toHaveCount(0)
  await expect(page.getByTestId("map-provenance-toggle")).toHaveText("Show provenance")
})

test("a suggested pair's pill reads 'Suggested · NN%' on desktop and only 'NN%' at 390px, clear of the right edge", async ({ page }) => {
  await setup(page)
  const pill = page.locator('[data-testid="map-arc-label"][data-arc="auto"]').first()
  await openMap(page)
  await expect(pill).toBeVisible()
  await expect(pill).toHaveText(/^Suggested · \d+%$/)
  await page.setViewportSize({ width: 390, height: 844 })
  await openMap(page)
  await expect(pill).toBeVisible()
  await expect(pill).toHaveText(/^\d+%$/)
  for (const b of await page.getByTestId("map-arc-label").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))) {
    expect(b).toBeLessThanOrEqual(390)
  }
  const attribution = (await page.locator(".react-flow__attribution").boundingBox())!
  for (const box of await page.getByTestId("map-arc-label").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    const apart = box.right <= attribution.x || box.left >= attribution.x + attribution.width || box.bottom <= attribution.y || box.top >= attribution.y + attribution.height
    expect(apart).toBe(true)
  }
})

test("reduced motion: no marching edge, no pulse, no shake", async ({ page }) => {
  await setup(page)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openMap(page)
  await dragTo(page, SPOT, await centre(page, PERP), false)
  await expect(page.getByTestId(PERP)).toHaveCSS("animation-name", "none")
  await dragTo(page, SPOT, await centre(page, "map-node-demo:spot:USOL"), false)
  await expect(page.getByTestId("map-node-demo:spot:USOL")).toHaveCSS("animation-name", "none")
  await page.mouse.up()
  await page.getByTestId("auto-link").click()
  await expect(page.getByTestId("map-march").first()).toBeHidden()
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
  await context.close()
})

test("390px: a vertical map, readable labels, no sideways scroll and a two-snap bottom sheet", async ({ page }) => {
  const { errors } = await setup(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await openMap(page)
  // Spot row above the shorts row; no source rail; the phone how-to line.
  const spot = (await page.getByTestId(SPOT).boundingBox())!
  const perp = (await page.getByTestId(PERP).boundingBox())!
  expect(spot.y + spot.height).toBeLessThanOrEqual(perp.y)
  await expect(page.locator(".react-flow__node-box")).toHaveCount(0)
  await expect(page.getByTestId("map-status")).toHaveText("Tap a spot, then a perp, to preview a hedge.")
  await expect(page.getByTestId("map-zoom")).toBeHidden()
  const sizes = await page.locator('[data-testid^="map-node-"]').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(64)
  expect(await minLabelPx(page)).toBeGreaterThanOrEqual(11)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.getByTestId("map-node-demo:spot:UETH").click()
  await page.getByTestId(ETH_PERP).click()
  const sheet = page.getByTestId("hedge-preview")
  await expect(sheet).toBeVisible()
  // 45%: the header, before and after, and the button.
  await expect(page.getByTestId("hp-delta")).toBeVisible()
  await expect(page.getByTestId("hp-coverage")).toBeHidden()
  await page.waitForTimeout(400)
  let b = (await sheet.boundingBox())!
  expect(b.x).toBe(0)
  expect(b.width).toBe(390)
  expect(b.y + b.height).toBeCloseTo(844, 0)
  expect(b.height).toBeCloseTo(844 * 0.45, 0)
  // 90%: the full ticket.
  await page.getByTestId("hp-handle").click()
  await expect(page.getByTestId("hp-coverage")).toBeVisible()
  await page.waitForTimeout(400)
  b = (await sheet.boundingBox())!
  expect(b.height).toBeCloseTo(844 * 0.9, 0)
  await page.getByTestId("hp-handle").click()
  await page.waitForTimeout(400)
  expect((await sheet.boundingBox())!.height).toBeCloseTo(844 * 0.45, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(sheet).not.toContainText("right panel")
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
  // 24 bubbles in each column: all drawn, each between the 72px minimum and 120px (before the map's zoom).
  await expect(page.locator('[data-testid^="map-node-"]')).toHaveCount(48)
  const sizes = await page.locator('[data-testid^="map-node-"]').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)))
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(72)
  expect(Math.max(...sizes)).toBeLessThanOrEqual(120)
  await page.getByTestId(`map-node-${ADDRESS}:spot:C0`).focus()
  await page.keyboard.press("Enter")
  await page.getByTestId(`map-node-${ADDRESS}:perp:C0`).focus()
  await page.keyboard.press("Enter")
  await expect(page.getByTestId("hp-spot-mid")).toContainText("$9.90")
  await expect(page.getByTestId("hp-spot-mid")).toContainText("spot mid")
  await expect(page.getByTestId("hp-perp-mark")).toContainText("$10.00")
  await expect(page.getByTestId("hp-basis")).toContainText("+$0.10")
})
