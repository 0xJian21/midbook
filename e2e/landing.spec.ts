import { expect, test, type Page } from "@playwright/test"

async function expectLanding(page: Page) {
  await page.goto("/")
  const hero = page.getByTestId("hero")
  await expect(hero.getByText("An agent for your whole on-chain portfolio")).toBeVisible()
  const cta = page.getByRole("link", { name: "Open console" })
  await expect(cta).toBeVisible()
  await expect(cta).toHaveAttribute("href", "/app")

  const home = page.locator("header").getByRole("link", { name: "Midbook home" })
  await expect(home).toBeVisible()
  await expect(home).toHaveAttribute("href", "/")
  await expect(page.getByRole("link", { name: "Security" })).toHaveAttribute("href", "#security")

  const security = page.getByTestId("security")
  await expect(security.getByRole("heading", { name: /Security/ })).toBeVisible()
  await expect(security.getByText("You approve every move", { exact: true })).toBeVisible()
  await expect(security.getByText(/one-time, trade-only key that can't withdraw to another address/i).first()).toBeVisible()
  await expect(security.getByText(/used for that one move and never stored/i)).toBeVisible()
  await expect(security.getByText(/no standing trade key/i).first()).toBeVisible()
  await expect(page.getByText(/your wallet signs|you sign each move|wallet connects only to sign/i)).toHaveCount(0)
  await expect(security.getByText(/in the app or Telegram/)).toBeVisible()
  await expect(security.getByText(/spend cap/i).first()).toBeVisible()
  await expect(security.getByText(/data, not instructions/i)).toBeVisible()
  // M7 as built: one approved IOC on testnet, a labelled option B demo signer, option C not built.
  await expect(security.getByText(/on Hyperliquid testnet only/)).toBeVisible()
  await expect(security.getByText(/option C, not built yet/)).toBeVisible()
  await expect(security.getByText(/Mainnet is blocked in code/)).toBeVisible()
  await expect(page.getByText(/read-only and holds no keys|Phase 1 is read-only|waits for your explicit approval/i)).toHaveCount(0)
  await expect(page.locator("footer").getByText(/Executes only on Hyperliquid testnet/)).toBeVisible()
  await expect(page.locator("footer").getByRole("link", { name: "Pitch slides" })).toHaveAttribute("href", "/slides")
  await expect(page.getByText(/agent wallet|revoke|transfer/i)).toHaveCount(0)
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
  await expect(page.getByText(/quantum|AI-proof/i)).toHaveCount(0)
  await expect(page.locator("header img")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Open console", exact: true })).toHaveCount(1)
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
  await expect(page.locator("main svg:not([aria-hidden='true'])")).toHaveCount(0)

  const what = page.getByTestId("what")
  await expect(what.getByRole("heading", { name: "What Midbook is" })).toBeVisible()
  await expect(what.getByText(/Hyperliquid basis traders/)).toBeVisible()

  const loop = page.getByTestId("loop")
  await expect(loop.getByRole("listitem")).toHaveText([
    /^1\. Paste an address/,
    /^2\. Explain/,
    /^3\. Intent/,
    /^4\. Testnet sign/,
    /^5\. Result/,
  ])

  const caps = page.getByTestId("caps")
  for (const title of ["$500 per order", "$2,000 per day", "Testnet only", "Human approval", "Denied stays denied"]) {
    await expect(caps.getByRole("heading", { name: title })).toBeVisible()
  }
  await expect(caps.getByText(/can't be approved/)).toBeVisible()

  const audit = page.getByTestId("audit")
  await expect(audit.getByRole("heading", { name: "Audit trail on Hedera" })).toBeVisible()
  await expect(audit.getByText(/HashScan topic link/)).toBeVisible()

  const demo = page.getByTestId("demo-data")
  await expect(demo.getByText("Demo data", { exact: true })).toBeVisible()
  await expect(demo.getByText("Drifting", { exact: true })).toBeVisible()
  await expect(demo.getByText("+8.0%")).toBeVisible()
  await expect(demo.getByText("under-hedged", { exact: true })).toBeVisible()
  await expect(demo.getByText("920 HYPE")).toBeVisible()
  await expect(demo.getByText("1,000 HYPE")).toBeVisible()
  await expect(demo.getByText("Invented example, not a live account.")).toBeVisible()
  await expect(demo.getByText("+10.95% / yr")).toBeVisible()
  await expect(demo.getByText("42%")).toBeVisible()
}

test("landing at desktop size", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await expectLanding(page)
  const box = await page.getByTestId("cta-app").boundingBox()
  expect(box!.y + box!.height).toBeLessThanOrEqual(800)
  await page.getByRole("link", { name: "Open console" }).click()
  await expect(page).toHaveURL(/\/app$/)
})

test("landing at phone size has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await expectLanding(page)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})
