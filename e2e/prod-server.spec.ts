import { execSync, spawn, type ChildProcess } from "node:child_process"
import { expect, test } from "@playwright/test"
import { auditSite } from "../scripts/web-audit.ts"
import { CLIENT_ROUTES } from "../src/lib/clientRoutes.ts"

// Runs the built dist through server/prod.ts (what `pnpm start` runs) on its own port, offline, with no operator env.
// Not through pnpm: SIGTERM would stop only the wrapper, and the orphaned server would answer the next run with old code.
const PORT = 4179
const base = `http://127.0.0.1:${PORT}`
let proc: ChildProcess

test.beforeAll(async () => {
  execSync("pnpm build", { stdio: "ignore" })
  proc = spawn(process.execPath, ["--import", "tsx", "server/prod.ts"], {
    env: { ...process.env, MIDBOOK_SERVER_PORT: String(PORT), MIDBOOK_AUDIT_OFFLINE: "1" },
    stdio: "ignore",
  })
  await expect.poll(() => fetch(base).then((r) => r.ok, () => false), { timeout: 30_000 }).toBe(true)
})

test.afterAll(() => {
  proc.kill("SIGTERM")
})

test("prod server serves the landing page, the SPA fallback and the offline audit API", async ({ page }) => {
  await page.goto(`${base}/`)
  await expect(page.locator("body")).not.toBeEmpty()
  await page.goto(`${base}/app/portfolio?demo=1&tab=positions`)
  await expect(page.getByTestId("group-SOL")).toBeVisible()
  // The order size ships in the production build too (#40 item 2).
  await page.getByTestId("group-SOL").getByTestId("hedge-group-expand").click()
  await expect(page.getByTestId("intent-notional")).toBeVisible()
  const r = await fetch(`${base}/api/audit`)
  expect(r.status).toBe(200)
  expect(await r.json()).toEqual({ configured: false, events: [] })
})

test("prod server mounts /api/quote and /api/ens behind the origin guard (offline: no RPC call)", async () => {
  const origin = { Origin: base }
  for (const path of ["/api/quote?underlying=ETH&amount=3", "/api/ens?address=0xd8da6bf26964af9d7eed9e03e53415d37aa96045"]) {
    const r = await fetch(`${base}${path}`, { headers: origin })
    expect(r.status).toBe(502)
    expect(await r.json()).toEqual({ ok: false, error: "rpc_failed" })
    expect((await fetch(`${base}${path}`, { headers: { Origin: "http://evil.example" } })).status).toBe(403)
  }
})

test("the built site passes the web audit", async () => {
  expect(await auditSite(base)).toEqual([])
})

test("every client route opens directly with 200 and never shows the not-found page", async ({ page }) => {
  await page.route((url) => url.origin !== base, (route) => route.abort())
  for (const route of CLIENT_ROUTES.map((r) => r.replace(":id", "x"))) {
    for (const url of new Set([route, `${route.replace(/\/$/, "")}/?from=test`])) {
      expect((await page.goto(base + url))!.status(), url).toBe(200)
      await expect(page.locator("a, button, [data-testid=intro]").first(), url).toBeVisible()
      await expect(page.getByTestId("not-found"), url).toHaveCount(0)
    }
  }
})

test("an unknown path is a real 404 with a way back", async ({ page }) => {
  for (const url of ["/nope", "/app/nope?x=1"]) {
    expect((await page.goto(base + url))!.status(), url).toBe(404)
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible()
  }
  await page.getByRole("link", { name: "Home" }).click()
  await expect(page.getByTestId("hero")).toBeVisible()
  expect((await fetch(`${base}/api/nope`)).headers.get("content-type")).toContain("application/json")
})

test("the hero shows before any script or stylesheet loads", async ({ page }) => {
  await page.route("**/*.{js,css}", (route) => route.abort())
  await page.goto(`${base}/`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("An agent for your whole on-chain portfolio.")
  await expect(page.getByTestId("hero-mascot")).toBeVisible()
  // Styled: the console's button colour, not a bare link.
  await expect(page.getByTestId("cta-app")).toHaveCSS("background-color", "rgb(110, 139, 255)")
})

test("without JavaScript every section of the landing is visible", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  await page.goto(`${base}/`)
  const blocks = page.locator("[data-reveal]")
  expect(await blocks.count()).toBeGreaterThan(20)
  for (const block of await blocks.all()) await expect(block).toHaveCSS("opacity", "1")
  await page.close()
})

test("with JavaScript a section below the fold is revealed on scroll", async ({ page }) => {
  await page.route((url) => url.origin !== base, (route) => route.abort())
  await page.goto(`${base}/`)
  const heading = page.locator("#trust-title")
  await expect(heading).toHaveCSS("opacity", "0")
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toHaveCSS("opacity", "1")
})

test("after the load event the landing downloads the console without running it, and leaves the chart alone", async ({ page }) => {
  await page.route((url) => url.origin !== base, (route) => route.abort())
  await page.route("**/assets/ConsoleRoutes-*", async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `globalThis.consoleRan = true;${await response.text()}` })
  })
  const consoleRan = () => page.evaluate(() => "consoleRan" in globalThis)
  await page.goto(`${base}/`)
  const started = (chunk: string) =>
    page.evaluate((c) => performance.getEntriesByType("resource").find((e) => e.name.includes(`/assets/${c}-`))?.startTime ?? null, chunk)
  await expect.poll(() => started("ConsoleRoutes")).not.toBeNull()
  const loadEvent = await page.evaluate(() => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).loadEventStart)
  expect(await started("ConsoleRoutes")).toBeGreaterThanOrEqual(loadEvent)
  // Running it would block a slow phone while the visitor is still reading.
  await page.waitForTimeout(500)
  expect(await consoleRan()).toBe(false)
  expect(await started("PayoffChart")).toBeNull()

  // Opening /app runs the copy that is already here.
  const scripts: string[] = []
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()))
  await page.getByTestId("cta-app").click()
  await expect(page).toHaveURL(`${base}/app`)
  await expect.poll(consoleRan).toBe(true)
  expect(scripts.filter((url) => url.includes("/ConsoleRoutes-"))).toEqual([])
})

test("when the download ahead of time fails, the link still opens the console", async ({ page }) => {
  await page.route((url) => url.origin !== base, (route) => route.abort())
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(String(e)))
  let failed = 0
  await page.route("**/assets/ConsoleRoutes-*", (route) => (failed++ ? route.fallback() : route.abort()))
  await page.goto(`${base}/`)
  await expect.poll(() => failed).toBe(1)
  await page.getByTestId("cta-app").click()
  await expect(page.getByTestId("app-skeleton")).toHaveCount(0)
  await expect(page.locator("main")).toBeVisible()
  expect(errors).toEqual([])
})

test("for a visitor who saves data, the landing loads the console and the chart only when they get to them", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true } }))
  const scripts: string[] = []
  page.on("request", (r) => r.resourceType() === "script" && scripts.push(r.url()))
  const loaded = (chunk: string) => scripts.some((url) => url.includes(`/assets/${chunk}-`))
  const market = { id: "m1", question: "Will Bitcoin dip to $80,000 by December 31, 2026?", slug: "btc-80k", url: "https://polymarket.com/event/btc-80k", outcomes: [{ name: "Yes", price: 0.25 }, { name: "No", price: 0.75 }], volume24h: 1000, endDate: "2026-12-31T17:00:00.000Z", underlying: "BTC" }
  await page.route((url) => url.origin !== base, (route) => route.abort())
  await page.route("https://api.hyperliquid.xyz/info", (route) => route.fulfill({ json: { BTC: "90000" } }))
  await page.route("**/api/polymarket/trending**", (route) => route.fulfill({ json: { ok: true, fetchedAt: 1, markets: [market] } }))
  await page.clock.install()
  await page.goto(`${base}/`)
  // The data is there and the page has been open for a while, but the visitor has not moved.
  await expect(page.getByTestId("hb-market")).toHaveCount(1)
  await page.clock.runFor(10_000)
  await page.waitForLoadState("networkidle")
  expect(loaded("ConsoleRoutes")).toBe(false)
  expect(loaded("PayoffChart")).toBe(false)

  await page.getByTestId("hedge-live").scrollIntoViewIfNeeded()
  await expect(page.getByTestId("payoff-chart")).toBeVisible()
  await page.getByTestId("hb-info").click()
  await expect(page.getByText("Polymarket settles on its own rules")).toBeVisible()
  await page.keyboard.press("Escape")
  expect(loaded("ConsoleRoutes")).toBe(false)

  await page.getByTestId("hb-cta").hover()
  await expect.poll(() => loaded("ConsoleRoutes")).toBe(true)
})

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`React takes over the prerendered landing without replacing it (motion: ${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion })
    const errors: string[] = []
    page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()))
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.route((url) => url.origin !== base, (route) => route.abort())
    await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => Object.assign(window, { firstHero: document.querySelector("#top") }), { capture: true, once: true }))
    await page.goto(`${base}/`)
    // The coin buttons answer only once React is attached.
    const eth = page.getByTestId("hb-coin-ETH")
    await expect(async () => {
      await eth.click()
      await expect(eth).toHaveAttribute("aria-pressed", "true", { timeout: 200 })
    }).toPass()
    expect(await page.evaluate(() => (window as unknown as { firstHero: Element }).firstHero === document.querySelector("#top"))).toBe(true)
    await expect(page.locator(".landing")).toHaveClass(reducedMotion === "reduce" ? /^(?!.*l-reveal)/ : /l-reveal/)
    expect(errors).toEqual([])
  })
}

test("no script in the landing's HTML violates the report-only CSP (SA-16)", async ({ page }) => {
  // Offline: only the server under test answers.
  await page.route((url) => url.origin !== base, (route) => route.abort())
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { cspViolations: seen })
    document.addEventListener("securitypolicyviolation", (e) => seen.push(`${e.effectiveDirective} ${e.blockedURI}`))
  })
  await page.goto(`${base}/`)
  await expect(page.locator("h1").first()).toBeVisible()
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1)
  const violations = () => page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)
  expect(await violations()).toEqual([])
  // Control: the listener does see an inline script that would run.
  await page.evaluate(() => document.head.append(Object.assign(document.createElement("script"), { textContent: "void 0" })))
  await expect.poll(violations).toEqual(["script-src-elem inline"])
})

test("portfolio labels use the dark theme's muted colour, which is readable on a card", async ({ page }) => {
  await page.goto(`${base}/app/portfolio?demo=1`)
  await expect(page.locator("dt", { hasText: "Net worth" })).toHaveCSS("color", "rgb(139, 153, 174)")
})
