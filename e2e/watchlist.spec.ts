import { expect, test } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, ONE, perUser, totals, TWO } from "./fixtures/watchlist"

const EMPTY = "Paste a Hyperliquid address to see your PnL."

async function add(page: import("@playwright/test").Page, address: string) {
  await page.getByLabel("Wallet address").fill(address)
  await page.getByRole("button", { name: "Add" }).click()
}

const accountValue = (page: import("@playwright/test").Page) => page.getByTestId("stat-account-value")

test("empty state shows the exact copy and the demo link", async ({ page }) => {
  await page.goto("/app")
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Try demo data" })).toBeVisible()
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
})

test("add an address, then remove it back to the empty state", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto("/app")
  await add(page, ONE)
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await expect(page.getByTestId("data-source-badge")).toHaveText("Live")
  await expect(page.getByRole("checkbox", { name: `Include ${ONE}` })).toBeChecked()

  await page.getByRole("button", { name: `Remove ${ONE}` }).click()
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible()
  await expect(page.getByTestId("data-source-badge")).toHaveCount(0)
})

test("duplicate address with different hex case is a no-op", async ({ page }) => {
  const lower = "0x" + "ab".repeat(20)
  await mockInfo(page, defaults, { [lower]: perUser[ONE] })
  await page.goto("/app")
  await add(page, lower)
  await add(page, "0x" + "AB".repeat(20))
  await expect(page.getByRole("checkbox")).toHaveCount(1)
  await expect(page.getByText(lower, { exact: true })).toBeVisible()
})

test("invalid address shows the error and makes no request", async ({ page }) => {
  const calls = await mockInfo(page, defaults, perUser)
  await page.goto("/app")
  await add(page, "0x123")
  await expect(page.getByRole("alert")).toContainText("Invalid address")
  await expect(page.getByText(EMPTY, { exact: true })).toBeVisible()
  expect(calls).toEqual([])
})

test("ticking and unticking changes the totals and rows", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto("/app")
  await add(page, ONE)
  await add(page, TWO)
  await expect(accountValue(page)).toHaveText(totals.both.accountValue)
  await expect(page.getByTestId("stat-margin-used")).toHaveText(totals.both.margin)
  // Same coin on both addresses merges into one row.
  await expect(page.getByRole("row", { name: /^ETH -3 / })).toBeVisible()

  await page.getByRole("checkbox", { name: `Include ${ONE}` }).uncheck()
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)
  await expect(page.getByRole("row", { name: /^ETH -2 / })).toBeVisible()

  await page.getByRole("checkbox", { name: `Include ${ONE}` }).check()
  await page.getByRole("checkbox", { name: `Include ${TWO}` }).uncheck()
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await expect(page.getByRole("row", { name: /^ETH -1 / })).toBeVisible()
})

test("a failed address stays listed and the totals show a dash, not a partial sum", async ({ page }) => {
  await mockInfo(page, defaults, { [ONE]: perUser[ONE], [TWO]: "fail" })
  await page.goto("/app")
  await add(page, ONE)
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
  await add(page, TWO)
  await expect(page.getByRole("alert")).toContainText("HTTP 500")
  await expect(accountValue(page)).toHaveText("—")
  await expect(page.getByTestId("stat-margin-used")).toHaveText("—")
  await expect(page.getByRole("checkbox", { name: `Include ${TWO}` })).toBeVisible()

  // Excluding the failed address restores a real total.
  await page.getByRole("checkbox", { name: `Include ${TWO}` }).uncheck()
  await expect(accountValue(page)).toHaveText(totals.one.accountValue)
})

test("the list and tick state survive a reload and the totals match the ticked subset", async ({ page }) => {
  const calls = await mockInfo(page, defaults, perUser)
  await page.goto("/app")
  await add(page, ONE)
  await add(page, TWO)
  await expect(accountValue(page)).toHaveText(totals.both.accountValue)
  await page.getByRole("checkbox", { name: `Include ${ONE}` }).uncheck()
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)

  const before = calls.length
  await page.goto("/app")
  await expect(page.getByRole("checkbox", { name: `Include ${ONE}` })).not.toBeChecked()
  await expect(page.getByRole("checkbox", { name: `Include ${TWO}` })).toBeChecked()
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)
  // Portfolios are refetched on load, not read from storage.
  expect(calls.length).toBeGreaterThan(before)
  const stored = await page.evaluate(() => localStorage.getItem("midbook.watchlist"))
  expect(JSON.parse(stored!)).toEqual([
    { address: ONE, included: false },
    { address: TWO, included: true },
  ])
})

test("?address= adds the address to the watchlist ticked", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto(`/app?address=${TWO}`)
  await expect(accountValue(page)).toHaveText(totals.two.accountValue)
  await expect(page.getByRole("checkbox", { name: `Include ${TWO}` })).toBeChecked()
})

test("demo view ignores the watchlist and never calls the info API", async ({ page }) => {
  await page.route("https://api.hyperliquid.xyz/info", () => {
    throw new Error("the demo view must not call the Hyperliquid API")
  })
  await page.addInitScript((a) => localStorage.setItem("midbook.watchlist", JSON.stringify([{ address: a, included: true }])), ONE)
  await page.goto("/app?demo=1")
  await expect(page.getByTestId("data-source-badge")).toHaveText("Demo data")
})
