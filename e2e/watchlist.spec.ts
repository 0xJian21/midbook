import { expect, test } from "@playwright/test"
import { addWallet, closeWallets, expectCounted, openWallets, setCounted } from "./fixtures/wallets"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, ONE, perUser, totals, TWO } from "./fixtures/watchlist"

const EMPTY = "Add a wallet to see its positions across Hyperliquid and Polymarket. Watch-only: no keys, no signing."
const add = addWallet

const accountValue = (page: import("@playwright/test").Page) => page.getByTestId("stat-account-value")
const positionsTab = (page: import("@playwright/test").Page) => page.getByTestId("tab-positions").click()
const overviewTab = (page: import("@playwright/test").Page) => page.getByTestId("tab-overview").click()

test("empty state shows the exact copy and the add form", async ({ page }) => {
  await page.goto("/app/portfolio")
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible()
  await expect(page.getByLabel("Wallet address")).toBeVisible()
  await expect(page.getByLabel("Wallet address")).toBeFocused()
  await expect(page.getByRole("link", { name: "View demo" })).toHaveAttribute("href", "/app/portfolio?demo=1")
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
})

test("add an address, then remove it back to the empty state", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await expect(page.getByTestId("data-source-badge")).toHaveText("Live")
  await expectCounted(page, "Wallet 1", true)

  const remove = async () => {
    await openWallets(page)
    await page.getByRole("button", { name: "More for Wallet 1" }).click()
    await page.getByRole("menuitem", { name: "Remove" }).click()
    await expect(page.getByTestId("remove-confirm")).toContainText("Remove Wallet 1?")
    await page.getByTestId("remove-confirm").getByRole("button", { name: "Remove" }).click()
    await expect(page.getByText(EMPTY, { exact: true })).toBeVisible()
  }
  await remove()
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
  // The 6s Undo toast brings it back.
  await page.getByTestId("toast").getByRole("button", { name: "Undo" }).click()
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
})

test("a duplicate in a different hex case is refused with a message and keeps the typed text", async ({ page }) => {
  const lower = "0x" + "ab".repeat(20)
  const upper = "0x" + "AB".repeat(20)
  await mockInfo(page, defaults, { [lower]: perUser[ONE] })
  await page.goto("/app/portfolio")
  await add(page, lower)
  await setCounted(page, "Wallet 1", false)
  await add(page, upper)
  await expect(page.getByRole("alert")).toContainText("Already in your watchlist")
  await expect(page.getByLabel("Wallet address")).toHaveValue(upper)
  await expect(page.getByRole("checkbox")).toHaveCount(1)
  await expect(page.getByRole("checkbox", { name: "Include Wallet 1" })).not.toBeChecked()
})

test("invalid address shows the error and makes no request", async ({ page }) => {
  const calls = await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await add(page, "0x123")
  await expect(page.getByRole("alert")).toContainText("Invalid address")
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible()
  expect(calls).toEqual([])
})

test("ticking and unticking changes the totals and rows", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await add(page, TWO)
  await expect(accountValue(page)).toHaveText(totals.both.accountValue)
  await expect(page.getByTestId("stat-margin-used")).toHaveText(totals.both.margin)
  // Each address keeps its own leg row.
  await positionsTab(page)
  await page.getByTestId("positions-segment-legs").click()
  const eth = (a: string) => page.getByTestId(`pf-row-${a}:perp:ETH`)
  await expect(eth(ONE)).toContainText("1 ETH")
  await expect(eth(TWO)).toContainText("2 ETH")

  await setCounted(page, "Wallet 1", false)
  await expect(eth(ONE)).toHaveCount(0)
  await expect(eth(TWO)).toContainText("2 ETH")
  await overviewTab(page)
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)

  await setCounted(page, "Wallet 1", true)
  await setCounted(page, "Wallet 2", false)
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await positionsTab(page)
  await page.getByTestId("positions-segment-legs").click()
  await expect(eth(TWO)).toHaveCount(0)
  await expect(eth(ONE)).toContainText("1 ETH")
})

test("a failed address stays listed; the answered wallet still counts, with a Partial chip and Retry", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: perUser[ONE], [TWO]: "fail" })
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await add(page, TWO)
  await expect(page.getByTestId("status-strip")).toContainText("Hyperliquid didn't answer for Wallet 2")
  await expect(page.getByTestId("partial-chip")).toContainText("Partial · 1 of 2 wallets")
  await expect(page.getByTestId("partial-chip")).toHaveAttribute("title", "Waiting on Wallet 2")
  await expect(page.getByTestId("status-strip")).not.toContainText("Error")
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await openWallets(page)
  await expect(page.getByRole("checkbox", { name: "Include Wallet 2" })).toBeVisible()
  await expect(page.getByTestId("venue-hyperliquid").nth(1)).toHaveAttribute("data-status", "failed")
  await closeWallets(page)

  // Excluding the failed address restores a real total.
  await setCounted(page, "Wallet 2", false)
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
})

test("the list and tick state survive a reload and the totals match the ticked subset", async ({ page }) => {
  const calls = await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await add(page, TWO)
  await expect(accountValue(page)).toHaveText(totals.both.accountValue)
  await setCounted(page, "Wallet 1", false)
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)

  const before = calls.length
  await page.goto("/app/portfolio")
  await expectCounted(page, "Wallet 1", false)
  await expectCounted(page, "Wallet 2", true)
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)
  // Portfolios are refetched on load, not read from storage.
  expect(calls.length).toBeGreaterThan(before)
  const stored = await page.evaluate(() => localStorage.getItem("midbook.watchlist:0x00000000000000000000000000000000000000a1"))
  expect(JSON.parse(stored!)).toEqual([
    { address: ONE, included: false },
    { address: TWO, included: true },
  ])
})

test("?address= adds the address to the watchlist ticked", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto(`/app/portfolio?address=${TWO}`)
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)
  await expectCounted(page, "Wallet 1", true)
})

test("demo view ignores the watchlist and never calls the info API", async ({ page }) => {
  await page.route("https://api.hyperliquid.xyz/info", () => {
    throw new Error("the demo view must not call the Hyperliquid API")
  })
  await page.addInitScript((a) => localStorage.setItem("midbook.watchlist:0x00000000000000000000000000000000000000a1", JSON.stringify([{ address: a, included: true }])), ONE)
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("data-source-badge")).toHaveText("Demo")
})

for (const width of [390, 1440]) {
  test(`wallet rows show an alias and the short address, never the full one, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await mockInfo(page, defaults, perUser)
    await page.goto("/app/portfolio")
    await add(page, ONE)
    await openWallets(page)
    await expect(page.getByTestId("address-row")).toHaveText("Wallet 1")
    await expect(page.getByTestId("wallet-address-short")).toHaveText("0x1111…1111")
    await expect(page.getByTestId("wallets-list")).not.toContainText(ONE)
    await expect(page.getByTestId("wallet-row").locator("[data-testid^=badge-]:visible").first()).toBeVisible()
    await expect(page.getByRole("checkbox", { name: "Include Wallet 1" })).toBeVisible()
    await expect(page.getByRole("button", { name: "More for Wallet 1" })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
