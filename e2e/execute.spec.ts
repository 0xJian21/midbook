import { expect, test, type Page } from "@playwright/test"
import { mockAuditPosting } from "./fixtures/mock-audit"

// /api/execute and /api/audit are mocked: nothing here reaches or Hyperliquid.
const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
]

const LABEL =
  "Placed on Hyperliquid testnet by Midbook's testnet signer, for this one order. No real funds move."

async function mockExecute(page: Page, reply: { status: number; json: unknown }, freeze = { frozen: false, updatedAt: null as string | null }) {
  await page.route("**/api/freeze", (route) => route.fulfill({ status: 200, json: { ok: true, ...freeze } }))
  const bodies: Record<string, unknown>[] = []
  await page.route("**/api/execute", (route) => {
    bodies.push(route.request().postDataJSON() as Record<string, unknown>)
    return route.fulfill(reply)
  })
  const exchange: string[] = []
  await page.route(/hyperliquid.*\/exchange/, (route) => {
    exchange.push(route.request().url())
    return route.abort()
  })
  return { bodies, exchange }
}

async function approveSol(page: Page) {
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("exec-btn-SOL")).toHaveCount(0)
  await page.getByTestId("draft-approve-SOL").click()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Approved")
}

// Polled: right after a viewport resize the layout may not have settled yet.
async function noHorizontalOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
    .toBeLessThanOrEqual(0)
}

const executedRow = {
  sequenceNumber: 200,
  envelope: {
    v: 1,
    ts: "2026-12-05T10:01:00.000Z",
    event: {
      type: "executed",
      intentId: "SOL-1",
      underlying: "SOL",
      market: "SOL",
      side: "sell",
      notionalUsd: 300,
      orderId: 123,
      fill: "filled",
      scope: "testnet",
    },
  },
}

for (const s of SIZES) {
  test(`approved intent: Execute, Cancel, Execute, Confirm shows the fill and the executed audit row (${s.name})`, async ({ page }) => {
    await page.setViewportSize({ width: s.width, height: s.height })
    await mockAuditPosting(page)
    const { bodies, exchange } = await mockExecute(page, {
      status: 200,
      json: { ok: true, status: "filled", orderId: 123, filledSize: "2.97", avgPrice: "99.81", audit: executedRow },
    })
    await approveSol(page)

    await expect(page.getByTestId("exec-label-SOL")).toHaveText(LABEL)
    await page.getByTestId("exec-btn-SOL").click()
    await expect(page.getByTestId("exec-confirm-text-SOL")).toHaveText(
      "Place one IOC sell order on Hyperliquid testnet for SOL perp, up to $300.00?",
    )
    // Cancel sends nothing.
    await page.getByTestId("exec-cancel-SOL").click()
    await expect(page.getByTestId("exec-confirm-SOL")).toHaveCount(0)
    expect(bodies).toHaveLength(0)

    await page.getByTestId("exec-btn-SOL").click()
    await page.getByTestId("exec-confirm-SOL").click()
    await expect(page.getByTestId("exec-result-SOL")).toHaveText("Filled 2.97 SOL at 99.81 on testnet, order 123.")

    expect(bodies).toHaveLength(1)
    expect(Object.keys(bodies[0]).sort()).toEqual(["eventId", "market", "notionalUsd", "scope", "side", "underlying"])
    expect(bodies[0]).toMatchObject({ underlying: "SOL", market: "SOL", side: "sell", notionalUsd: 300, scope: "demo" })
    expect(String(bodies[0].eventId)).toMatch(/^SOL-\d+:approved$/)
    expect(exchange).toHaveLength(0)

    await page.getByTestId("tab-activity").click()
    const row = page.getByRole("region", { name: "Audit log" }).getByTestId("audit-event-200")
    await expect(row).toHaveText(/Executed on testnet\s*SOL sell \$300\.00, order 123 filled\s*#200/)
    await row.scrollIntoViewIfNeeded()
    await expect(row).toBeVisible()
    await noHorizontalOverflow(page)
  })
}

test("a refusal is shown in words and nothing else happens", async ({ page }) => {
  await mockAuditPosting(page)
  const { bodies } = await mockExecute(page, { status: 409, json: { ok: false, error: "not_approved" } })
  await approveSol(page)
  await page.getByTestId("exec-btn-SOL").click()
  await page.getByTestId("exec-confirm-SOL").click()
  await expect(page.getByTestId("exec-result-SOL")).toHaveText(
    "Refused: this server has no recorded approval for this intent. Approve a fresh intent and try again.",
  )
  expect(bodies).toHaveLength(1)
  await page.getByTestId("tab-activity").click()
  await expect(page.getByRole("region", { name: "Audit log" })).not.toContainText("Executed on testnet")
  await page.getByTestId("tab-positions").click()
  for (const s of SIZES) {
    await page.setViewportSize({ width: s.width, height: s.height })
    await noHorizontalOverflow(page)
  }
})

test("a denied or rejected intent never shows Execute", async ({ page }) => {
  await mockAuditPosting(page)
  await mockExecute(page, { status: 500, json: {} })
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-ETH").click()
  await expect(page.getByTestId("draft-status-ETH")).toHaveText("Intent stated")
  await expect(page.getByTestId("exec-btn-ETH")).toHaveCount(0)
  // An M6-denied intent gets no decision buttons at all.
  await expect(page.getByTestId("draft-reject-ETH")).toHaveCount(0)
  await page.getByTestId("draft-btn-SOL").click()
  await page.getByTestId("draft-reject-SOL").click()
  await expect(page.getByTestId("exec-btn-SOL")).toHaveCount(0)
})

test("the order size states a small intent that the Permissions caps still check", async ({ page }) => {
  await mockAuditPosting(page)
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("group-SOL").getByTestId("hedge-group-expand").click()
  await expect(page.getByText("Leave blank to close the full drift. Your Permissions caps still apply.")).toBeVisible()
  await page.getByTestId("group-SOL").getByTestId("intent-notional").fill("15")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-summary-SOL")).toContainText("Sell 0.15 SOL perp, about $15.00")
  await expect(page.getByTestId("draft-rule-SOL")).toHaveText("Allowed by: within caps ($500 per order, $2,000 per day)")
  await page.getByTestId("group-ETH").getByTestId("hedge-group-expand").click()
  await page.getByTestId("group-ETH").getByTestId("intent-notional").fill("900")
  await page.getByTestId("draft-btn-ETH").click()
  await expect(page.getByTestId("draft-rule-ETH")).toHaveText("Over the per-order cap of $500.00, so Midbook won't put this intent up for approval.")
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(0)
})

test("a frozen server keeps Execute disabled and sends nothing", async ({ page }) => {
  await mockAuditPosting(page)
  const { bodies } = await mockExecute(page, { status: 423, json: { ok: false, error: "frozen" } }, { frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" })
  await approveSol(page)
  await expect(page.getByTestId("exec-frozen-SOL")).toContainText("Frozen")
  await expect(page.getByTestId("exec-btn-SOL")).toBeDisabled()
  expect(bodies).toHaveLength(0)
})

test("an unreachable freeze endpoint fails closed: Execute stays disabled", async ({ page }) => {
  await mockAuditPosting(page)
  const { bodies } = await mockExecute(page, { status: 200, json: { ok: false, error: "internal_error" } })
  await page.unroute("**/api/freeze")
  await page.route("**/api/freeze", (route) => route.abort())
  await approveSol(page)
  await expect(page.getByTestId("exec-frozen-SOL")).toContainText("Could not reach the server")
  await expect(page.getByTestId("exec-btn-SOL")).toBeDisabled()
  expect(bodies).toHaveLength(0)
})
