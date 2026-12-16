import { expect, test, type Locator, type Page } from "@playwright/test"
import { SMALL_ADDRESS, smallClearinghouse, smallMeta, smallSpot } from "./fixtures/draft"
import { mockInfo } from "./fixtures/mock-info"

const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]

async function loadSmall(page: Page) {
  await mockInfo(page, {
    clearinghouseState: smallClearinghouse,
    spotClearinghouseState: smallSpot,
    metaAndAssetCtxs: smallMeta,
  })
  // Count anything that would reach the exchange endpoint.
  const exchange: string[] = []
  await page.route("**/exchange*", (route) => {
    exchange.push(route.request().url())
    return route.abort()
  })
  await page.goto(`/app/portfolio?tab=positions&address=${SMALL_ADDRESS}`)
  await expect(page.getByRole("heading", { name: "Hedge groups" })).toBeVisible()
  return exchange
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

async function shot(page: Page, card: Locator, name: string) {
  for (const s of SIZES) {
    await page.setViewportSize({ width: s.width, height: s.height })
    await card.scrollIntoViewIfNeeded()
    await noHorizontalOverflow(page)
    await card.screenshot({ path: `docs/screenshots/m4-${name}-${s.name}.png` })
  }
}

test("demo ETH is over the cap: shows the deny text and no decision buttons", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-ETH").click()
  const card = page.getByTestId("draft-card-ETH")
  await expect(card).toContainText("Sell 3 ETH perp, about $9,000.00, to cut drift from +30.00% to 0.00%")
  await expect(card).toContainText("Demo")
  await expect(page.getByTestId("draft-footer-ETH")).toHaveText("Nothing is sent to the exchange.")
  await expect(card).not.toContainText("Approve in the app or Telegram")
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Intent stated")
  await expect(page.getByTestId("draft-rule-ETH")).toHaveText("Over the per-order cap of $500.00, so Midbook won't put this intent up for approval.")
  await expect(page.getByTestId("draft-rule-ETH")).not.toContainText("explicit human approval")
  // M6 already decided: neither Approve nor Reject.
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(0)
  await expect(page.getByTestId("draft-reject-ETH")).toHaveCount(0)
  await expect(card.getByRole("button")).toHaveCount(0)
  await shot(page, card, "deny")
})

test("demo SOL is inside the caps: approve records the decision with a time", async ({ page }) => {
  const exchange: string[] = []
  await page.route("**/exchange*", (route) => {
    exchange.push(route.request().url())
    return route.abort()
  })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  const card = page.getByTestId("draft-card-SOL")
  await expect(card).toContainText("Sell 3 SOL perp, about $300.00, to cut drift from +2.91% to 0.00%")
  await expect(card).toContainText("Demo")
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Intent stated")
  await expect(page.getByTestId("draft-rule-SOL")).toHaveText("Allowed by: within caps ($500 per order, $2,000 per day)")
  await expect(page.getByTestId("draft-decided-at-SOL")).toHaveCount(0)
  await shot(page, card, "allowed")

  await page.getByTestId("draft-approve-SOL").click()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Approved")
  await expect(page.getByTestId("draft-approve-SOL")).toHaveCount(0)
  await expect(page.getByTestId("draft-reject-SOL")).toHaveCount(0)
  const decidedAt = page.getByTestId("draft-decided-at-SOL")
  await expect(decidedAt).toBeVisible()
  const time = (await decidedAt.textContent())?.trim()
  expect(time).toBeTruthy()
  await shot(page, card, "approved")

  await page.reload()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Approved")
  await expect(page.getByTestId("draft-decided-at-SOL")).toHaveText(time!)
  expect(exchange).toEqual([])
})

test("only drifted groups get a Draft button", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("draft-btn-ETH")).toBeVisible()
  await expect(page.getByTestId("draft-btn-SOL")).toBeVisible()
  await expect(page.getByTestId("draft-btn-HYPE")).toHaveCount(0)
})

test("approve inside the caps records the decision and sends nothing", async ({ page }) => {
  const exchange = await loadSmall(page)
  await page.getByTestId("draft-btn-ETH").click()
  const card = page.getByTestId("draft-card-ETH")
  await expect(card).toContainText("Sell 0.03 ETH perp, about $90.00, to cut drift from +30.00% to 0.00%")
  await expect(card).toContainText("Live")
  await expect(page.getByTestId("draft-rule-ETH")).toHaveText("Allowed by: within caps ($500 per order, $2,000 per day)")
  await expect(page.getByTestId("draft-after-ETH")).toHaveText("0.00%")

  await page.getByTestId("draft-approve-ETH").click()
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Approved")
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(0)
  await expect(page.getByTestId("draft-reject-ETH")).toHaveCount(0)
  const time = (await page.getByTestId("draft-decided-at-ETH").textContent())?.trim()
  expect(time).toBeTruthy()

  await page.reload()
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Approved")
  await expect(page.getByTestId("draft-decided-at-ETH")).toHaveText(time!)
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(0)
  expect(exchange).toEqual([])
})

test("reject records the decision and it survives a reload", async ({ page }) => {
  const exchange = await loadSmall(page)
  await page.getByTestId("draft-btn-ETH").click()
  await page.getByTestId("draft-reject-ETH").click()
  const card = page.getByTestId("draft-card-ETH")
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Rejected")
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(0)
  await shot(page, card, "rejected")
  const time = (await page.getByTestId("draft-decided-at-ETH").textContent())?.trim()
  expect(time).toBeTruthy()

  await page.reload()
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Rejected")
  await expect(page.getByTestId("draft-decided-at-ETH")).toHaveText(time!)
  expect(exchange).toEqual([])
})

test("a decision is kept per address", async ({ page }) => {
  await loadSmall(page)
  await page.getByTestId("draft-btn-ETH").click()
  await page.getByTestId("draft-reject-ETH").click()
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("draft-card-ETH")).toHaveCount(0)
})

test("corrupt stored drafts are ignored", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("midbook.drafts.v1", "{nope"))
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("draft-btn-ETH")).toBeVisible()
  await expect(page.getByTestId("draft-card-ETH")).toHaveCount(0)
})

test("a stored decision for a group that is no longer shown is not rendered", async ({ page }) => {
  await page.addInitScript(() => {
    const d = {
      id: "BTC-1", underlying: "BTC", market: "BTC", side: "sell", status: "approved", size: 0.01,
      notionalUsd: 100, driftBefore: 0.1, driftAfter: 0, createdAt: 1,
      decision: { kind: "allow", rule: "within_caps" },
    }
    localStorage.setItem("midbook.drafts.v1", JSON.stringify({ demo: { BTC: d } }))
  })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await expect(page.getByTestId("draft-btn-ETH")).toBeVisible()
  await expect(page.getByTestId("draft-card-BTC")).toHaveCount(0)
})
