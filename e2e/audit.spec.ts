import { expect, test } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockAudit, liveAudit, unconfiguredAudit } from "./fixtures/mock-audit"
import { mockInfo } from "./fixtures/mock-info"

test("live trail: badges and events, no external links", async ({ page }) => {
  await mockAudit(page, liveAudit)
  await page.goto("/app/portfolio?tab=activity")
  const panel = page.getByRole("region", { name: "Audit log" })
  await expect(panel.getByText("Testnet", { exact: true })).toBeVisible()
  await expect(panel.getByText("Live", { exact: true })).toBeVisible()
  await expect(panel.getByText("Demo", { exact: true })).toHaveCount(0)

  const newest = panel.getByTestId("audit-event-12")
  await expect(newest).toContainText("Drift alert")
  await expect(newest).toContainText("ETH drift -3.50%")
  await expect(newest).toContainText("#12")
  const denied = panel.getByTestId("audit-event-10")
  await expect(denied.getByText("Denied", { exact: true })).toBeVisible()
  await expect(denied).toContainText("ETH sell $9,000.00 (over the $500 per-order cap)")
  await expect(panel.getByTestId("audit-event-9")).toContainText("Open hedge denied: over the $500 per-order cap")
  const text = await panel.innerText()
  expect(text).not.toMatch(/open_hedge|over_cap|over_order_cap|within_caps|Draft event/)
  await expect(panel.getByRole("link")).toHaveCount(0)
  const rows = panel.getByTestId(/^audit-event-/)
  await expect(rows.first()).toHaveAttribute("data-testid", "audit-event-12")
})

test("offline: demo data and no links", async ({ page }) => {
  await mockAudit(page, unconfiguredAudit)
  await page.goto("/app/portfolio?tab=activity")
  const panel = page.getByRole("region", { name: "Audit log" })
  await expect(panel.getByText("Demo", { exact: true })).toBeVisible()
  await expect(panel.getByText("The server keeps no audit log here: showing demo events")).toBeVisible()
  await expect(panel.getByText("Live", { exact: true })).toHaveCount(0)
  await expect(panel.getByTestId(/^audit-event-/).first()).toBeVisible()
  await expect(panel.getByRole("link")).toHaveCount(0)
  await expect(panel.getByTestId("audit-event-3")).toContainText("Open hedge denied: over the $500 per-order cap")
  expect(await panel.innerText()).not.toMatch(/open_hedge|over_cap|over_order_cap/)
})

test("/app/portfolio?demo=1: demo audit rows use the same human policy sentence", async ({ page }) => {
  await mockAudit(page, unconfiguredAudit)
  await page.goto("/app/portfolio?demo=1&tab=activity")
  const panel = page.getByRole("region", { name: "Audit log" })
  await expect(panel.getByTestId("audit-event-3")).toContainText("Open hedge denied: over the $500 per-order cap")
  await expect(panel.getByText("Policy decision", { exact: true })).toBeVisible()
  expect(await panel.innerText()).not.toMatch(/open_hedge|over_cap|over_order_cap/)
})

for (const failure of ["fail", "abort"] as const) {
  test(`audit fetch ${failure}: panel shows unavailable, portfolio still works`, async ({ page }) => {
    await mockAudit(page, failure)
    await mockInfo(page, {
      clearinghouseState: clearinghouse,
      spotClearinghouseState: spot,
      metaAndAssetCtxs: meta,
    })
    await page.goto(`/app/portfolio?tab=activity&address=${ADDRESS}`)
    await expect(page.getByText("Audit log unavailable")).toBeVisible()
    await page.getByTestId("tab-positions").click()
    await expect(page.getByRole("heading", { name: "Hedge groups" })).toBeVisible()
    await expect(page.getByRole("row", { name: /^HYPE/ }).first()).toBeVisible()
  })
}

test("the panel is read-only: no post button and no POST request", async ({ page }) => {
  const methods: string[] = []
  page.on("request", (r) => {
    if (r.url().includes("/api/audit")) methods.push(r.method())
  })
  await mockAudit(page, liveAudit)
  await page.goto("/app/portfolio?tab=activity")
  await expect(page.getByRole("region", { name: "Audit log" }).getByTestId("audit-event-12")).toBeVisible()
  await expect(page.getByRole("button", { name: /post|submit|send/i })).toHaveCount(0)
  // StrictMode runs the effect twice in dev, so only the method matters.
  expect(methods.length).toBeGreaterThan(0)
  expect(methods.filter((m) => m !== "GET")).toEqual([])
})

test("old on-chain event codes (draft_event, drafted, approved, rejected) render as human labels", async ({ page }) => {
  const stored = (seq: number, kind: string, decision: string, reason: string) => ({
    sequenceNumber: seq,
    envelope: {
      v: 1,
      ts: "2026-12-05T09:58:00.000Z",
      event: {
        type: "draft_event",
        eventId: `SOL-1764928500000:${kind}`,
        kind,
        underlying: "SOL",
        market: "SOL",
        side: "sell",
        notionalUsd: 300,
        decision,
        reason,
        scope: "live",
      },
    },
  })
  await mockAudit(page, {
    configured: true,
    events: [
      stored(24, "rejected", "allow", "within_caps"),
      stored(23, "approved", "allow", "within_caps"),
      stored(22, "drafted", "allow", "within_caps"),
    ],
  })
  await page.goto("/app/portfolio?tab=activity")
  const panel = page.getByRole("region", { name: "Audit log" })
  await expect(panel.getByTestId("audit-event-22").getByText("Intent stated", { exact: true })).toBeVisible()
  await expect(panel.getByTestId("audit-event-23").getByText("Approved", { exact: true })).toBeVisible()
  await expect(panel.getByTestId("audit-event-24").getByText("Rejected", { exact: true })).toBeVisible()
  expect(await panel.innerText()).not.toMatch(/Drafted|draft_event|drafted/)
})
