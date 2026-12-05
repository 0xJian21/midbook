import { expect, test, type Page } from "@playwright/test"

const SECTIONS = ["connect", "ask", "approve", "news", "signals", "hedge", "trust"]

function collectErrors(page: Page) {
  const errors: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text())
  })
  page.on("pageerror", (e) => errors.push(String(e)))
  return errors
}

async function sectionTop(page: Page, id: string) {
  return page.evaluate((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().top), id)
}

async function expectLanding(page: Page) {
  await page.goto("/")

  // Hero: the mascot at the centre of the orbit, venues as monogram chips, one headline, two CTAs.
  const hero = page.getByTestId("hero")
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
  await expect(hero.getByRole("heading", { level: 1 })).toHaveText("An agent for your whole on-chain portfolio.")
  await expect(hero.getByRole("img", { name: "The Midbook mascot" })).toBeVisible()
  const chips = hero.getByTestId("orbit-chip")
  await expect(chips).toHaveCount(7)
  for (const name of ["Hyperliquid", "Uniswap", "Hedera", "Polymarket", "ENS", "Add a DEX"]) {
    await expect(chips.filter({ hasText: name })).toHaveCount(1)
  }
  // Brand assets only: no third-party logo files.
  await expect(hero.locator("img:not([src^='data:']):not([src^='/'])")).toHaveCount(0)
  await expect(hero.getByText(/single-use, expiring approval/)).toBeVisible()
  const cta = hero.getByRole("link", { name: "Open the console" })
  await expect(cta).toBeVisible()
  await expect(cta).toHaveAttribute("href", "/app")
  await expect(hero.getByRole("link", { name: "Try demo" })).toHaveAttribute("href", "/app?demo=1")

  const home = page.locator("header").getByRole("link", { name: "Midbook home" })
  await expect(home).toHaveAttribute("href", "/")
  await expect(page.locator("header img")).toHaveCount(0)
  // The header is the logo and one button.
  await expect(page.getByTestId("header-try")).toHaveText("Try Midbook")
  await expect(page.getByTestId("header-try")).toHaveAttribute("href", "/app")
  await expect(page.locator("header a")).toHaveCount(2)
  await expect(page.getByText("Hyperliquid first")).toHaveCount(0)
  const strip = page.getByTestId("integrations")
  for (const name of ["Hyperliquid", "Uniswap", "Hedera", "ENS", "Polymarket", "Telegram", "x402", "MCP"]) {
    await expect(strip.getByRole("listitem").filter({ hasText: name })).toHaveCount(1)
  }

  // Five visual sections plus the trust strip, each one headline.
  const titles: Record<string, string> = {
    connect: "Connect wallets and venues.",
    ask: "Ask in plain words.",
    approve: "Every action is an intent you approve once.",
    news: "The news, read against your book.",
    signals: "News and markets, turned into suggestions.",
    hedge: "Hedge a perp with a prediction market.",
    trust: "Nothing moves without your yes.",
  }
  for (const id of SECTIONS) {
    const section = page.getByTestId(id)
    await section.scrollIntoViewIfNeeded()
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(titles[id])
  }

  const connectors = page.getByTestId("connectors-mock")
  for (const name of ["Hyperliquid", "Uniswap", "ENS", "Hedera", "MCP and x402", "Telegram", "Polymarket", "News", "Add connector"]) {
    await expect(connectors.getByRole("listitem").filter({ hasText: name }).first()).toBeVisible()
  }
  await expect(connectors.getByRole("list", { name: "Connecting" }).getByRole("listitem")).toHaveText([/Connect wallet/, /Sign in, no gas/, /watch-only/])
  await expect(connectors.getByRole("listitem").filter({ hasText: "Hyperliquid" })).toContainText("Live")
  await expect(connectors.getByText("watch-only")).toBeVisible()

  const chat = page.getByTestId("chat-mock")
  await expect(chat.getByText("What I checked")).toBeVisible()
  await expect(chat.locator("details")).toHaveCount(4)
  await expect(chat.getByText("93% hedged · 0.10 ETH exposed")).toBeVisible()
  const policy = chat.locator("details").filter({ hasText: "Policy check" })
  await expect(policy.getByText(/\$500 per order, \$2,000 per day/)).toBeHidden()
  await policy.locator("summary").click()
  await expect(policy.getByText(/\$500 per order, \$2,000 per day/)).toBeVisible()

  const flow = page.getByTestId("flow-mock")
  await expect(flow.getByText("Sell 0.10 ETH-PERP")).toBeVisible()
  await expect(flow.getByText("$350 of $500 per order")).toBeVisible()
  await expect(flow.getByText("$350 of $2,000 today")).toBeVisible()
  await expect(flow.getByText("Single-use approval")).toBeVisible()
  await expect(flow.getByText("Approved by you")).toBeVisible()
  await expect(flow.getByText(/testnet/).first()).toBeVisible()
  await expect(flow.getByRole("link", { name: "View on HashScan" })).toHaveAttribute(
    "href",
    "https://hashscan.io/testnet/topic/0.0.11719294",
  )
  await expect(page.getByTestId("approve").getByText(/labelled demo signer/)).toBeVisible()

  const news = page.getByTestId("news-mock")
  await expect(news.getByTestId("news-attached")).toContainText("ETH funding turns negative")
  await expect(news.getByTestId("news-cited")).toContainText("[1]")
  await expect(news.getByTestId("news-intent")).toContainText("Why:")
  await expect(news.getByTestId("news-intent")).toContainText("“ETH funding turns negative as perp shorts pile in”")

  const signals = page.getByTestId("signals-mock")
  await expect(signals.getByText("ETH below $3,000 on Dec 31?")).toBeVisible()
  await expect(page.getByTestId("signals-suggestion").getByText("Preview")).toBeVisible()
  await expect(signals.getByText("A suggestion only. Polymarket orders are not wired.")).toBeVisible()

  const hedge = page.getByTestId("hedge-mock")
  // The app's market view on example data: Long / Short and the odds cards work, nothing is fetched.
  await expect(hedge.getByTestId("pm-answer")).toContainText("The hedge pays if BTC ends")
  await hedge.getByTestId("pm-long").click()
  await expect(hedge.getByTestId("pm-long")).toHaveAttribute("aria-pressed", "true")
  await expect(hedge.getByText(/example odds/).first()).toBeVisible()
  await expect(hedge.getByText("Testnet", { exact: true })).toBeVisible()
  await expect(hedge.getByText("Preview", { exact: true })).toBeVisible()
  await expect(page.getByTestId("hedge").getByText(/Polymarket leg is preview only/)).toBeVisible()

  const trust = page.getByTestId("trust")
  for (const title of ["One approval per action", "Never asks for your keys", "Can't withdraw", "Mainnet blocked in code"]) {
    await expect(trust.getByRole("heading", { name: title })).toBeVisible()
  }
  await expect(trust.getByText(/\(option C\) is not built yet/)).toBeVisible()
  const footer = page.getByTestId("footer")
  await expect(footer.getByText("Born at ETHGlobal Agentic Markets 2026")).toBeVisible()
  await expect(footer.getByRole("link", { name: /0xJian21/ })).toHaveAttribute("href", "https://github.com/0xJian21")
  await expect(footer.getByTestId("built-on").getByRole("listitem")).toHaveCount(8)
  await expect(footer.getByText(/not audited/)).toBeVisible()

  // Claims that would not be true today.
  await expect(page.getByText(/agent wallet|revoke|transfer/i)).toHaveCount(0)
  await expect(page.getByText(/quantum|AI-proof/i)).toHaveCount(0)
  await expect(page.getByText(/your wallet signs|you sign each move/i)).toHaveCount(0)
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

  // Each section fills one screen, so it can be presented on its own.
  for (const id of SECTIONS.slice(0, 6)) {
    const h = await page.getByTestId(id).evaluate((el) => el.getBoundingClientRect().height)
    expect(h).toBeGreaterThanOrEqual(900)
  }

  // PageDown, arrows, Space, End and Home move between sections and set the hash.
  await page.keyboard.press("PageDown")
  await expect(page).toHaveURL(/#connect$/)
  await expect.poll(() => sectionTop(page, "connect")).toBe(0)
  await page.keyboard.press("ArrowRight")
  await expect(page).toHaveURL(/#ask$/)
  await expect.poll(() => sectionTop(page, "ask")).toBe(0)
  await page.keyboard.press(" ")
  await expect(page).toHaveURL(/#approve$/)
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

  await page.getByRole("link", { name: "Open the console" }).click()
  await expect(page).toHaveURL(/\/app$/)
  expect(errors).toEqual([])
})

test("landing at 390x844 has no horizontal overflow", async ({ page }) => {
  const errors = collectErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expectLanding(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  // Nothing in a section spills past the screen edge (the orbit is decorative and clipped by the hero).
  for (const id of ["connectors-mock", "chat-mock", "flow-mock", "news-mock", "signals-mock", "hedge-mock"]) {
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
  await page.goto("/")
  await expect(page.locator(".landing")).not.toHaveClass(/l-reveal/)
  const animation = await page.locator(".orbit-ring").first().evaluate((el) => getComputedStyle(el).animationName)
  expect(animation).toBe("none")
  // Content is shown without waiting for a scroll reveal.
  const opacity = await page.getByTestId("hedge-mock").evaluate((el) => getComputedStyle(el).opacity)
  expect(opacity).toBe("1")
})

test("the old /slides link lands on the landing", async ({ page }) => {
  await page.goto("/slides")
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("An agent for your whole")
})
