import { expect, test } from "@playwright/test"

// M7 LIVE PROOF. Places ONE real ~$15 marketable IOC on Hyperliquid TESTNET through the real app flow
// (state intent, approve, Execute, Confirm) and waits for the audit row.
// Run only by the operator, with Jian's OK: `pnpm test:live:m7`. Never in `pnpm test` or CI.
// Afterwards close the position: `pnpm hl:close --coin SOL`. Prints no key, signature or address.
const COIN = process.env.M7_LIVE_COIN === "ETH" ? "ETH" : "SOL"
const NOTIONAL = "15"

test(`live: execute one ~$${NOTIONAL} ${COIN} intent on testnet`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  const panel = page.getByRole("region", { name: "Audit log" })

  await page.getByTestId(`group-${COIN}`).getByTestId("hedge-group-expand").click()
  await page.getByTestId(`group-${COIN}`).getByTestId("intent-notional").fill(NOTIONAL)
  await page.getByTestId(`draft-btn-${COIN}`).click()
  await expect(page.getByTestId(`draft-summary-${COIN}`)).toContainText(`about $${NOTIONAL}.00`)
  // The approval must be recorded by this server's audit service before Execute can pass.
  await page.getByTestId("tab-activity").click()
  await expect(panel.getByText("Live", { exact: true })).toBeVisible()
  await expect(panel.getByText("Intent stated").first()).toBeVisible({ timeout: 60_000 })
  await page.getByTestId("tab-positions").click()
  await page.getByTestId(`draft-approve-${COIN}`).click()
  await page.getByTestId("tab-activity").click()
  await expect(panel.getByText("Approved").first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId("audit-post-failed")).toHaveCount(0)

  await page.getByTestId(`exec-btn-${COIN}`).click()
  await page.getByTestId(`exec-confirm-${COIN}`).click()
  const result = page.getByTestId(`exec-result-${COIN}`)
  await expect(result).toBeVisible({ timeout: 60_000 })
  const text = await result.innerText()
  console.log(`M7 result: ${text}`)
  expect(text).toMatch(/^(Filled .* order \d+\.|Order \d+ is resting)/)

  await expect(panel.getByText("Executed on testnet")).toBeVisible({ timeout: 60_000 })

  await page.getByTestId(`draft-card-${COIN}`).scrollIntoViewIfNeeded()
  await page.screenshot({ path: "/workspace/midbook-m7-1440.png", fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByTestId(`draft-card-${COIN}`).scrollIntoViewIfNeeded()
  await page.screenshot({ path: "/workspace/midbook-m7-390.png", fullPage: true })
})
