import { expect, test, type Page } from "@playwright/test"
import { mockAuditPosting } from "./fixtures/mock-audit"

const kinds = (posts: Record<string, unknown>[]) => posts.map((p) => p.kind)
// Intents are stated on the Positions tab; the audit log lives on the Activity tab.
const activity = (page: Page) => page.getByTestId("tab-activity").click()
const positions = (page: Page) => page.getByTestId("tab-positions").click()

test("draft events are posted once each and shown with their sequence numbers", async ({ page }) => {
  const posts = await mockAuditPosting(page)
  await page.goto("/app/portfolio?demo=1&tab=positions")

  // Under-cap SOL: drafted, then approved. Over-cap ETH: exactly one denied, no drafted.
  await page.getByTestId("draft-btn-SOL").click()
  await expect.poll(() => kinds(posts)).toEqual(["drafted"])
  await page.getByTestId("draft-approve-SOL").click()
  await expect.poll(() => kinds(posts)).toEqual(["drafted", "approved"])
  await page.getByTestId("draft-btn-ETH").click()
  await expect.poll(() => kinds(posts)).toEqual(["drafted", "approved", "denied"])
  // A denied intent has no decision buttons, so nothing more can be posted for it.
  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
  await expect(page.getByTestId("draft-reject-ETH")).toHaveCount(0)
  await expect(page.getByTestId("draft-approve-ETH")).toHaveCount(0)

  await activity(page)
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible()
  const panel = page.getByRole("region", { name: "Audit log" })
  const row = (seq: number, badge: string, text: string) =>
    expect(panel.getByTestId(`audit-event-${seq}`)).toHaveText(new RegExp(`${badge}\\s*${text.replace(/[$()]/g, "\\$&")}\\s*#${seq}`))
  await row(101, "Intent stated", "SOL sell $300.00 (within caps)")
  await expect(panel.getByTestId("audit-event-101").getByText("Intent stated", { exact: true })).toBeVisible()
  await row(102, "Approved", "SOL sell $300.00 (within caps)")
  await row(103, "Denied", "ETH sell $9,000.00 (over the $500 per-order cap)")
  await expect(page.getByTestId("audit-post-failed")).toHaveCount(0)

  // The panel shows labels, not the on-chain codes, and no "Draft event" or "Intent" type tag.
  const text = (await panel.innerText()).replace(/\s+/g, " ")
  expect(text).not.toMatch(/within_caps|over_order_cap|Draft event|Intent event/)

  // Bodies are the closed draft_event shape: enums, numbers and short ids, no free text.
  const keys = ["type", "eventId", "kind", "underlying", "market", "side", "notionalUsd", "decision", "reason", "scope"]
  for (const p of posts) {
    expect(Object.keys(p).sort()).toEqual([...keys].sort())
    expect(p.type).toBe("draft_event")
    expect(p.scope).toBe("demo")
    expect(String(p.eventId)).toMatch(/^[A-Za-z0-9]+-\d+:(drafted|denied|approved|rejected)$/)
    expect(String(p.reason)).toMatch(/^[a-z_]+$/)
    expect(JSON.stringify(p)).not.toMatch(/won't|Over the|Allowed by/)
  }
  expect(new Set(posts.map((p) => p.eventId)).size).toBe(3)
})

test("drafting then rejecting an allowed draft posts drafted and rejected", async ({ page }) => {
  const posts = await mockAuditPosting(page)
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await page.getByTestId("draft-reject-SOL").click()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Rejected")
  await activity(page)
  await expect(page.getByTestId("audit-event-101")).toBeVisible()
  const rejected = page.getByTestId("audit-event-102")
  await expect(rejected.getByText("Rejected", { exact: true })).toBeVisible()
  await expect(rejected).toContainText("SOL sell $300.00 (within caps)")
  expect(kinds(posts)).toEqual(["drafted", "rejected"])
})

test("reloading with stored decisions posts nothing and keeps the cards", async ({ page }) => {
  const posts = await mockAuditPosting(page)
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await page.getByTestId("draft-approve-SOL").click()
  await page.getByTestId("draft-btn-ETH").click()
  await expect.poll(() => posts.length).toBe(3)
  await activity(page)
  await expect(page.getByTestId("audit-event-103")).toBeVisible()

  await page.reload()
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible()
  await positions(page)
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Approved")
  await page.waitForTimeout(500)
  expect(posts).toHaveLength(3)
})

test("a failed post shows a small line and does not break the console", async ({ page }) => {
  await page.route("**/api/audit", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { configured: true, network: "testnet", topicId: "0.0.7654321", events: [] } })
      : route.fulfill({ status: 503, json: { ok: false, error: "not_configured" } }),
  )
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Intent stated")
  await page.getByTestId("draft-approve-SOL").click()
  await expect(page.getByTestId("draft-status-SOL")).toHaveText("Approved")
  // The server recorded nothing, so the card must not offer Execute.
  await expect(page.getByTestId("draft-unrecorded-SOL")).toBeVisible()
  await expect(page.getByTestId("exec-panel-SOL")).toHaveCount(0)
  await activity(page)
  await expect(page.getByTestId("audit-post-failed")).toBeVisible()
})

test("approve sends the server's token in a header, not in the event, and a lost token says so", async ({ page }) => {
  const posts = await mockAuditPosting(page)
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await expect.poll(() => posts.length).toBe(1)
  await expect(page.getByTestId("draft-restate-SOL")).toHaveCount(0)
  await page.getByTestId("draft-approve-SOL").click()
  await expect.poll(() => kinds(posts)).toEqual(["drafted", "approved"])
  expect(posts.approvalHeaders[0]).toMatch(/^tok-/)
  expect(JSON.stringify(posts)).not.toContain("tok-")
})

test("when the drafted post fails there is no token: the card says to state the intent again", async ({ page }) => {
  await page.route("**/api/audit", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: { configured: true, network: "testnet", topicId: "0.0.7654321", events: [] } })
      : route.fulfill({ status: 503, json: { ok: false, error: "not_configured" } }),
  )
  await page.goto("/app/portfolio?demo=1&tab=positions")
  await page.getByTestId("draft-btn-SOL").click()
  await expect(page.getByTestId("draft-restate-SOL")).toContainText("State the intent again")
})
