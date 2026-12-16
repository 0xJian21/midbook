import { expect, test } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, ONE, perUser, TWO } from "./fixtures/watchlist"
import { addWallet, openWallets } from "./fixtures/wallets"

// The default test session is the watch-only wallet 0x…a1.
const SIGNED = "0x00000000000000000000000000000000000000a1"
const DEMO_WALLET = "0x6e25e5d971bda9799f7a5242f4720b5b3f939200"

test("?demo=1 shows the demo banner; Add your wallet drops demo, keeps the tab and focuses the input", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1&tab=positions")
  const banner = page.getByTestId("demo-wallet-banner")
  await expect(banner).toContainText("You're viewing a demo book. Add your wallet to see your own.")
  await expect(banner.getByText("Demo", { exact: true })).toBeVisible()
  await expect(page.getByTestId("cluster-name")).toHaveValue("Demo portfolio")
  await banner.getByRole("button", { name: "Add your wallet" }).click()
  await expect(page).toHaveURL(/tab=positions/)
  await expect(page).not.toHaveURL(/demo=1/)
  await expect(page.getByLabel("Wallet address")).toBeFocused()
})

test("in demo the trigger opens the same surface, and opening it does not move the page", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1")
  const before = (await page.getByTestId("tab-overview").boundingBox())!.y
  await page.getByTestId("wallets-toggle").click()
  await expect(page.getByTestId("wallets-popover")).toBeVisible()
  await expect(page.getByTestId("address-row")).toHaveText("Demo wallet")
  expect((await page.getByTestId("tab-overview").boundingBox())!.y).toBe(before)
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("wallets-popover")).toHaveCount(0)
})

test("live: the switcher shows alias, short address and a badge, opens without a layout shift, and a rename survives a reload", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await addWallet(page, ONE)
  await expect(page.getByTestId("stat-account-value")).toBeVisible()
  const before = (await page.getByTestId("tab-overview").boundingBox())!.y
  await openWallets(page)
  expect((await page.getByTestId("tab-overview").boundingBox())!.y).toBe(before)
  await expect(page.getByTestId("wallet-address-short")).toHaveText("0x1111…1111")
  await page.getByRole("button", { name: "More for Wallet 1" }).click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await page.getByTestId("rename-input").fill("Main book")
  await page.getByTestId("rename-input").press("Enter")
  await expect(page.getByTestId("address-row")).toHaveText("Main book")
  await page.reload()
  await openWallets(page)
  await expect(page.getByTestId("address-row")).toHaveText("Main book")
})

test("a wallet that is the signed-in one shows Signed in and the header says 1 signed in; others are Watch-only", async ({ page }) => {
  await mockInfo(page, defaults, { ...perUser, [SIGNED]: perUser[ONE] })
  await page.goto("/app/portfolio")
  await addWallet(page, ONE)
  await expect(page.getByTestId("badge-watch").first()).toBeVisible()
  await expect(page.getByText("1 signed in")).toHaveCount(0)
  await addWallet(page, SIGNED)
  await expect(page.getByText("1 signed in")).toBeVisible()
  await openWallets(page)
  const rows = page.getByTestId("wallet-row")
  await expect(rows.nth(0).locator("[data-testid=badge-watch]:visible")).toBeVisible()
  await expect(rows.nth(1).locator("[data-testid=badge-signed]:visible")).toBeVisible()
})

test.describe("signed out, on the demo list", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("adding the first wallet unticks the demo wallets with an Undo toast; Undo counts them again", async ({ page }) => {
    await mockInfo(page, defaults, { [DEMO_WALLET]: perUser[TWO], [ONE]: perUser[ONE] })
    await page.goto("/app/portfolio")
    await expect(page.getByTestId("demo-wallet-banner")).toBeVisible()
    await expect(page.getByText("2 wallets · 1 counted")).toBeVisible()
    await addWallet(page, ONE)
    await expect(page.getByTestId("toast")).toContainText("Demo wallets hidden from totals")
    await expect(page.getByTestId("demo-wallet-banner")).toHaveCount(0)
    await expect(page.getByText("3 wallets · 1 counted")).toBeVisible()
    await page.getByTestId("toast").getByRole("button", { name: "Undo" }).click()
    await expect(page.getByText("3 wallets · 2 counted")).toBeVisible()
  })
})

test("390px: the switcher is a bottom sheet with 64px rows, and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await addWallet(page, ONE)
  await openWallets(page)
  await expect(page.getByTestId("wallets-sheet")).toBeVisible()
  await expect(page.getByTestId("sheet-handle")).toBeVisible()
  expect((await page.getByTestId("wallet-row").locator("[data-wallet-row]").boundingBox())!.height).toBeGreaterThanOrEqual(64)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("wallets-sheet")).toHaveCount(0)
})

test("the switcher is keyboard driven: arrows move, Space ticks, F2 renames, Delete asks to remove", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await page.goto("/app/portfolio")
  await addWallet(page, ONE)
  await addWallet(page, TWO)
  await openWallets(page)
  const rows = page.locator("[data-wallet-row]")
  await rows.nth(0).focus()
  await page.keyboard.press("ArrowDown")
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press(" ")
  await expect(page.getByRole("checkbox", { name: "Include Wallet 2" })).not.toBeChecked()
  await page.keyboard.press("F2")
  await expect(page.getByTestId("rename-input")).toBeFocused()
  await page.keyboard.press("Escape")
  await rows.nth(1).focus()
  await page.keyboard.press("Delete")
  await expect(page.getByTestId("remove-confirm")).toContainText("Remove Wallet 2?")
})
