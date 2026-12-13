import type { Page } from "@playwright/test"

// Mocks GET /api/audit.
export async function mockAudit(page: Page, response: unknown | "fail" | "abort") {
  await page.route("**/api/audit", (route) => {
    if (response === "abort") return route.abort()
    if (response === "fail") return route.fulfill({ status: 500, body: "boom" })
    return route.fulfill({ json: response })
  })
}

// Mocks GET (empty live trail) and POST /api/audit. Each POST gets the next sequence number, as the
// real server would; posted bodies are collected so tests can count and inspect them. Like the real
// server, a drafted allow intent gets an approval token in its reply and an approved event without
// that token in the x-midbook-approval header is refused with 403 (and not collected).
export async function mockAuditPosting(page: Page) {
  const posts: Record<string, unknown>[] = []
  const tokens = new Map<string, string>()
  const approvalHeaders: (string | undefined)[] = []
  await page.route("**/api/audit", (route) => {
    const req = route.request()
    if (req.method() === "GET") {
      return route.fulfill({ json: { configured: true, events: [] } })
    }
    const event = req.postDataJSON() as Record<string, unknown>
    const base = String(event.eventId).replace(/:[a-z]+$/, "")
    if (event.kind === "approved") {
      const sent = req.headers()["x-midbook-approval"]
      approvalHeaders.push(sent)
      if (!sent || sent !== tokens.get(base)) {
        return route.fulfill({ status: 403, json: { ok: false, error: sent ? "approval_token_invalid" : "approval_token_required" } })
      }
    }
    posts.push(event)
    const approvalToken = event.kind === "drafted" ? `tok-${posts.length}-${"a".repeat(40)}` : undefined
    if (approvalToken) tokens.set(base, approvalToken)
    return route.fulfill({
      json: {
        ...(approvalToken ? { approvalToken } : {}),
        ok: true,
        sequenceNumber: 100 + posts.length,
        ts: "2026-12-05T10:00:00.000Z",
        event,
      },
    })
  })
  return Object.assign(posts, { approvalHeaders })
}

const ADDRESS ="0x2222222222222222222222222222222222222222"

export const liveAudit = {
  configured: true,
  events: [
    {
      sequenceNumber: 12,
      envelope: {
        v: 1,
        ts: "2026-12-05T10:00:00.000Z",
        event: { type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: -3.5 },
      },
    },
    {
      sequenceNumber: 11,
      envelope: {
        v: 1,
        ts: "2026-12-05T09:58:00.000Z",
        event: {
          type: "group_detected",
          address: ADDRESS,
          underlying: "HYPE",
          spotNotionalUsd: 60000,
          perpShortNotionalUsd: 59000,
        },
      },
    },
    {
      sequenceNumber: 10,
      envelope: {
        v: 1,
        ts: "2026-12-05T09:55:00.000Z",
        event: {
          type: "draft_event",
          eventId: "ETH-1764928500000:denied",
          kind: "denied",
          underlying: "ETH",
          market: "ETH",
          side: "sell",
          notionalUsd: 9000,
          decision: "deny",
          reason: "over_order_cap",
          scope: "live",
        },
      },
    },
    {
      sequenceNumber: 9,
      envelope: {
        v: 1,
        ts: "2026-12-05T09:50:00.000Z",
        event: { type: "policy_decision", action: "open_hedge", decision: "deny", reason: "over_order_cap" },
      },
    },
  ],
}

export const unconfiguredAudit = { configured: false, events: [] }
