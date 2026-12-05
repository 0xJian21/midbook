import { expect, test } from "@playwright/test"

test("landing and console load", async ({ page }) => {
  await page.goto("/")
  await expect(
    page.getByRole("heading", { level: 1, name: "An agent for your whole on-chain portfolio." }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Open the console" }).click()
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByRole("link", { name: "Midbook home" }).first()).toBeVisible()
  await expect(page.getByLabel("Message Midbook")).toBeVisible()

  await page.goto("/app/portfolio")
  await expect(page.getByRole("heading", { name: "Portfolio" })).toBeVisible()
  await expect(page.getByLabel("Wallet address")).toBeVisible()
})
