import { expect, type Page } from "@playwright/test"

// The wallet switcher is a popover (a sheet under 1024px). Open it only when it is not already open.
export async function openWallets(page: Page) {
  const input = page.getByLabel("Wallet address")
  const toggle = page.getByTestId("wallets-toggle")
  await expect(input.or(toggle).first()).toBeVisible()
  if (await input.isVisible()) return
  await toggle.click()
  await expect(page.getByTestId("wallets-list")).toBeVisible()
}

export const closeWallets = (page: Page) => page.keyboard.press("Escape")

// Adds from the switcher footer, or from the empty state when there is no wallet yet.
export async function addWallet(page: Page, address: string) {
  await openWallets(page)
  await page.getByLabel("Wallet address").fill(address)
  await page.getByRole("button", { name: "Add", exact: true }).click()
}

// Ticks or unticks a wallet in the switcher, then closes it so the page underneath is clickable.
export async function setCounted(page: Page, name: string, on: boolean) {
  await openWallets(page)
  const box = page.getByRole("checkbox", { name: `Include ${name}` })
  await (on ? box.check() : box.uncheck())
  await closeWallets(page)
}

export async function expectCounted(page: Page, name: string, on: boolean) {
  await openWallets(page)
  const box = page.getByRole("checkbox", { name: `Include ${name}` })
  await (on ? expect(box).toBeChecked() : expect(box).not.toBeChecked())
  await closeWallets(page)
}
