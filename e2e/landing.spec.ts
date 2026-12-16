import { expect, test, type Page } from "@playwright/test"

const SECTIONS = ["connect", "map", "ask", "news", "signals", "hedge", "trust"]

function collectErrors(page: Page) {
  const errors: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text())
  })
  page.on("pageerror", (e) => errors.push(String(e)))
  return errors
}

async function sectionTop(page: Page, id: string) {
  return page.evaluate((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().top) + 0, id)
}

// The landing reads live sources (news, Polymarket, Hyperliquid); here they are mocked and nothing leaves the test.
const PIC = "https://img.example/story.png"
const NEWS = { title: "Bitcoin slides as funding flips negative", url: "https://www.coindesk.com/markets/btc", publishedAt: "2026-12-06T01:00:00.000Z", source: "coindesk", sourceName: "CoinDesk", summary: "BTC fell.", image: PIC }
const MARKET = {
  id: "m1",
  question: "Will Bitcoin dip to $80,000 by December 31, 2026?",
  slug: "btc-80k",
  url: "https://polymarket.com/event/btc-80k",
  outcomes: [
    { name: "Yes", price: 0.25 },
    { name: "No", price: 0.75 },
  ],
  volume24h: 1000,
  endDate: "2026-12-31T17:00:00.000Z",
  underlying: "BTC",
}
async function mockLive(page: Page) {
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
  await page.route("https://img.example/**", (r) => r.fulfill({ contentType: "image/png", body: PNG }))
  await page.route("**/api/news/feed**", (r) => r.fulfill({ json: { ok: true, fetchedAt: 1, items: [NEWS, { ...NEWS, url: `${NEWS.url}-2`, title: "Ether ETF flows" }, { ...NEWS, url: `${NEWS.url}-3`, title: "Solana upgrade" }] } }))
  await page.route("**/api/polymarket/trending**", (r) => r.fulfill({ json: { ok: true, fetchedAt: 1, markets: [MARKET] } }))
  await page.route("**/api/tokens/trending**", (r) => r.fulfill({ json: { ok: true, fetchedAt: 1, tokens: [] } }))
  await page.route("https://api.hyperliquid.xyz/info", (r) => r.fulfill({ json: { BTC: "90000", ETH: "3000" } }))
}

// The connect and ask demos step on timers (650 and 1000 ms a step, about 17 s for both). Each poll moves the page's
// fake clock 1.5 s on instead of waiting it out, so the test does not depend on how fast the machine is.
async function playUntil(page: Page, check: () => Promise<boolean>) {
  await expect
    .poll(async () => {
      await page.clock.runFor(1500)
      return check()
    }, { intervals: [100], timeout: 15_000 })
    .toBe(true)
}

async function expectLanding(page: Page) {
  await mockLive(page)
  await page.clock.install()
  await page.goto("/")

  // Hero (after [01]): a "New" pill, one headline, one button, three features; the mascot in the orbit of venue marks.
  const hero = page.getByTestId("hero")
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
  await expect(hero.getByRole("heading", { level: 1 })).toHaveText("An agent for your whole on-chain portfolio.")
  await expect(hero.getByRole("img", { name: "The Midbook mascot" })).toBeVisible()
  await expect(page.getByTestId("hero-new")).toContainText("New")
  const chips = hero.getByTestId("orbit-chip")
  await expect(chips).toHaveCount(4)
  for (const name of ["Hyperliquid", "Uniswap", "Polymarket", "ENS"]) await expect(chips.filter({ hasText: name })).toHaveCount(1)
  await expect(hero.locator("img:not([src^='data:']):not([src^='/'])")).toHaveCount(0)
  const cta = hero.getByRole("link", { name: "Try Midbook" })
  await expect(cta).toBeVisible()
  await expect(cta).toHaveAttribute("href", "/app")
  await expect(hero.getByRole("link", { name: /demo/i })).toHaveCount(0)

  const home = page.locator("header").getByRole("link", { name: "Midbook home" })
  await expect(home).toHaveAttribute("href", "/")
  await expect(page.getByTestId("header-try")).toHaveText("Try Midbook")
  await expect(page.getByTestId("header-try")).toHaveAttribute("href", "/app")
  await expect(page.locator("header a")).toHaveCount(2)
  const strip = page.getByTestId("integrations")
  await expect(strip.getByRole("listitem")).toHaveCount(4)
  for (const name of ["Telegram", "x402", "MCP"]) await expect(strip.getByText(name)).toHaveCount(0)

  const titles: Record<string, string> = {
    connect: "Connect your wallets and venues.",
    map: "See what hedges what.",
    ask: "Ask. It shows its work, then asks for your yes.",
    news: "Today's news, read against your book.",
    signals: "Prices, odds and news, turned into a hedge.",
    hedge: "Hedge a perp with a prediction market.",
    trust: "Nothing moves without your yes.",
  }
  for (const id of SECTIONS) {
    const section = page.getByTestId(id)
    await section.scrollIntoViewIfNeeded()
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(titles[id])
  }

  // A strip of app screens under the hero: five, in this order, with these labels.
  const shots = page.getByTestId("product-strip").getByRole("img")
  await expect(shots).toHaveCount(5)
  expect(await shots.evaluateAll((els) => els.map((e) => e.getAttribute("alt")))).toEqual([
    "Portfolio: hedge groups, drift and margin in one strip",
    "Link map: drag a leg onto what it hedges",
    "Chat: it reads your positions, then answers",
    "Approval: one single-use key, in the app or Telegram",
    "Permissions: your caps and allowed coins",
  ])

  // Link map: its own section (a static shot, not the React Flow bundle), kickers run 01 to 07.
  await expect(page.getByTestId("map").getByTestId("map-shot")).toBeVisible()
  const kickers = await page.locator(".l-kicker").evaluateAll((els) => els.map((e) => e.textContent?.slice(0, 2)))
  expect(kickers.filter((k) => /^0\d$/.test(k ?? ""))).toEqual(["01", "02", "03", "04", "05", "06", "07"])
  await expect(page.getByTestId("connect-shot")).toHaveAttribute("alt", "Midbook portfolio: hedge groups and net delta across your wallets")

  // Connect plays the app's flow: Sign in, the login modal, then your wallets appear, then venues turn Active.
  const connect = page.getByTestId("connect-flow")
  await connect.scrollIntoViewIfNeeded()
  await expect(connect.getByTestId("connect-venue")).toHaveCount(4)
  await expect(connect.getByTestId("connect-book")).toHaveAttribute("data-open", "false")
  await playUntil(page, async () => (await connect.getByTestId("connect-venue").last().getAttribute("data-on")) === "true")
  await expect(connect.getByTestId("connect-book")).toHaveAttribute("data-open", "true")
  await expect(connect.getByText("Main book")).toBeVisible()
  // The rows mirror the app's switcher: alias, short mono address (never a full one), a signed-in or watch-only badge.
  await expect(connect.getByText("0x6e25…9200")).toBeVisible()
  await expect(connect.getByTestId("connect-book").getByText("Signed in")).toBeVisible()
  await expect(connect.getByTestId("connect-book").getByText("Watch-only")).toBeVisible()
  await expect(connect).not.toContainText(/0x[0-9a-f]{40}/i)

  // Ask: tool cards, the answer, the intent with its permission and session key, Approve, filled, the audit record.
  const ask = page.getByTestId("ask-flow")
  await ask.scrollIntoViewIfNeeded()
  // Fast-forward to the audit record's step only: its 500 ms fade runs on real time, inside the last step's hold.
  await playUntil(page, async () => (await ask.getByTestId("ask-audit").getAttribute("class"))!.includes("opacity-100"))
  await expect(ask.getByTestId("ask-audit")).toHaveCSS("opacity", "1")
  await expect(ask.getByTestId("ask-intent")).toContainText("Sell 0.10 ETH-PERP")
  await expect(ask.getByTestId("ask-intent")).toContainText("Permission: Hedge drift ≤ $500 per order, from Settings")
  await expect(ask.getByTestId("ask-intent")).toContainText("New session key, single use, expires in 10 min")
  await expect(ask.getByTestId("ask-audit")).toContainText("Recorded in the audit log")

  // News: live stories with their pictures, attached as chips.
  const news = page.getByTestId("news-live")
  await expect(news.getByTestId("news-live-card")).toHaveCount(3)
  await expect(news.getByTestId("news-live-card").first()).toContainText("Bitcoin slides as funding flips negative")
  await expect(news.locator(`img[src='${PIC}']`).first()).toBeVisible()
  // A card is one toggle (added, then off again); the icon beside it opens the story.
  const card = news.getByTestId("news-live-card").nth(2)
  await expect(card.getByRole("button")).toHaveAttribute("aria-pressed", "false")
  await card.getByRole("button").click()
  await expect(card.getByRole("button")).toHaveAttribute("aria-pressed", "true")
  await expect(news).toContainText("Solana upgrade")
  await card.getByRole("button").click()
  await expect(card.getByRole("button")).toHaveAttribute("aria-pressed", "false")
  await expect(card.getByTestId("news-live-source")).toHaveAttribute("href", `${NEWS.url}-3`)

  // Signals: the hedge in dollars. $1,000 of BTC at $90,000 loses $111.11 at $80,000; half shorted pays $55.56,
  // $40 YES at 25¢ pays $120, so the net there is +$64.44.
  const signals = page.getByTestId("signals-live")
  await expect(signals.getByTestId("signals-btc")).toHaveText("$90,000.00")
  await expect(signals.getByTestId("signals-market")).toContainText(MARKET.question)
  const suggestion = page.getByTestId("signals-suggestion")
  await expect(suggestion).toContainText("BTC drops 11.1% to $80,000: you lose")
  await expect(suggestion).toContainText("−$111.11")
  await expect(suggestion).toContainText("+$55.56")
  await expect(suggestion).toContainText("+$120.00")
  await expect(suggestion.getByTestId("signals-net")).toHaveText("+$64.44")

  // Hedge: coin, side, one or more markets, three lines in dollars, and one button for both legs.
  const hedge = page.getByTestId("hedge-live")
  await expect(hedge.getByTestId("payoff-chart")).toBeVisible()
  await expect(hedge.getByTestId("hb-market")).toHaveCount(1)
  await expect(hedge.getByTestId("hb-summary")).toContainText("Short 0.0011 BTC perp (~$100) + $5 NO on BTC > $80k.")
  await expect(hedge.getByTestId("hb-cta")).toHaveText("Do it in Midbook")
  await expect(hedge).toContainText("Prediction leg: manual for now")
  await expect(hedge.getByRole("button", { name: /state|approve/i })).toHaveCount(0)

  const trust = page.getByTestId("trust")
  for (const title of ["One key per move", "Never asks for your keys", "Caps and an allowlist", "You approve every move"]) {
    await expect(trust.getByRole("heading", { name: title })).toBeVisible()
  }
  await expect(trust.getByText(/option [BC]/)).toHaveCount(0)
  await expect(trust).toContainText("single-use, trade-only key")
  await expect(trust).toContainText("only the coins you allow")
  await expect(trust).toContainText("In the app or Telegram")
  const footer = page.getByTestId("footer")
  await expect(footer.getByText("An agent for your whole on-chain portfolio")).toBeVisible()
  await expect(footer.getByRole("navigation", { name: "Footer" }).getByRole("link")).toHaveCount(3)
  await expect(footer.getByTestId("built-on")).toHaveText("Hyperliquid · Polymarket · Uniswap · ENS")
  await expect(footer.getByText(/not audited/)).toBeVisible()

  // No preview or example labels, and no claims that would not be true today.
  await expect(page.getByText(/\bPreview\b|example odds|Example/)).toHaveCount(0)
  await expect(page.getByText(/agent wallet|revoke|transfer/i)).toHaveCount(0)
  await expect(page.getByText(/quantum|AI-proof/i)).toHaveCount(0)
  await expect(page.locator("a[href='/slides']")).toHaveCount(0)
}

test("landing at 1440x900: hero, sections and presenter keys", async ({ page }) => {
  const errors = collectErrors(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expectLanding(page)

  await page.goto("/")
  const box = await page.getByTestId("cta-app").boundingBox()
  expect(box!.y + box!.height).toBeLessThanOrEqual(900)
  await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("link")).toHaveCount(8)
  // Desktop snaps one section per wheel or swipe.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe("y mandatory")

  // Each section fills one screen, so it can be presented on its own.
  for (const id of SECTIONS) {
    const h = await page.getByTestId(id).evaluate((el) => el.getBoundingClientRect().height)
    expect(h).toBeGreaterThanOrEqual(900)
  }

  // PageDown, arrows, Space, End and Home move between sections and set the hash.
  await page.keyboard.press("PageDown")
  await expect(page).toHaveURL(/#connect$/)
  await expect.poll(() => sectionTop(page, "connect")).toBe(0)
  await page.keyboard.press("ArrowRight")
  await expect(page).toHaveURL(/#map$/)
  await expect.poll(() => sectionTop(page, "map")).toBe(0)
  await page.keyboard.press("ArrowRight")
  await expect(page).toHaveURL(/#ask$/)
  await expect.poll(() => sectionTop(page, "ask")).toBe(0)
  await page.keyboard.press(" ")
  await expect(page).toHaveURL(/#news$/)
  await page.keyboard.press("ArrowUp")
  await expect(page).toHaveURL(/#ask$/)
  await page.keyboard.press("End")
  await expect(page).toHaveURL(/#trust$/)
  await page.keyboard.press("Home")
  await expect(page).toHaveURL(/#top$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)

  // A hash link opens straight on its section.
  await page.goto("/#hedge")
  await expect.poll(() => sectionTop(page, "hedge")).toBe(0)

  await page.getByTestId("cta-app").click()
  await expect(page).toHaveURL(/\/app$/)
  expect(errors).toEqual([])
})

test("landing at 390x844 has no horizontal overflow", async ({ page }) => {
  const errors = collectErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expectLanding(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  // Hero: the three features show under a full-width CTA; the Link map shot fits.
  await expect(page.getByTestId("hero-features").getByRole("listitem")).toHaveCount(3)
  await expect(page.getByTestId("hero-features")).toBeVisible()
  expect((await page.getByTestId("cta-app").boundingBox())!.width).toBeGreaterThan(300)
  const mapBox = await page.getByTestId("map-shot").boundingBox()
  expect(mapBox!.x + mapBox!.width).toBeLessThanOrEqual(390)
  // Nothing in a section spills past the screen edge (the orbit is decorative and clipped by the hero).
  for (const id of ["connect-flow", "ask-flow", "news-live", "signals-live", "hedge-live"]) {
    const box = await page.getByTestId(id).boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
  }
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeHidden()
  await page.goto("/")
  const box = await page.getByTestId("cta-app").boundingBox()
  expect(box!.y + box!.height).toBeLessThanOrEqual(844)
  expect(errors).toEqual([])
})

test("landing respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await mockLive(page)
  await page.goto("/")
  await expect(page.locator(".landing")).not.toHaveClass(/l-reveal/)
  const animation = await page.locator(".orbit-ring").first().evaluate((el) => getComputedStyle(el).animationName)
  expect(animation).toBe("none")
  // Content is shown without waiting for a scroll reveal.
  const opacity = await page.getByTestId("hedge-live").evaluate((el) => getComputedStyle(el).opacity)
  expect(opacity).toBe("1")
  // The scripted flows show their last step straight away, and nothing snaps.
  await page.getByTestId("ask-flow").scrollIntoViewIfNeeded()
  await expect(page.getByTestId("ask-flow")).toHaveAttribute("data-step", "9")
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe("none")
})

test("the old /slides link lands on the landing", async ({ page }) => {
  await page.goto("/slides")
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("An agent for your whole")
})
