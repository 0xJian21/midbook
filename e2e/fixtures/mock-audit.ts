import type { Page } from "@playwright/test"

// Mocks GET /api/audit. Nothing reaches Hedera or HashScan.
export async function mockAudit(page: Page, response: unknown | "fail" | "abort") {
  await page.route("**/api/audit", (route) => {
    if (response === "abort") return route.abort()
    if (response === "fail") return route.fulfill({ status: 500, body: "boom" })
    return route.fulfill({ json: response })
  })
}

// Mocks GET (empty live topic) and POST /api/audit. Each POST gets the next sequence number, as the
// real server would; posted bodies are collected so tests can count and inspect them.
export async function mockAuditPosting(page: Page) {
  const posts: Record<string, unknown>[] = []
  await page.route("**/api/audit", (route) => {
    const req = route.request()
    if (req.method() === "GET") {
      return route.fulfill({ json: { configured: true, network: "testnet", topicId: "0.0.7654321", events: [] } })
    }
    const event = req.postDataJSON() as Record<string, unknown>
    posts.push(event)
    return route.fulfill({
      json: {
        ok: true,
        topicId: "0.0.7654321",
        sequenceNumber: 100 + posts.length,
        consensusTimestamp: null,
        ts: "2026-12-05T10:00:00.000Z",
        event,
      },
    })
  })
  return posts
}

const ADDRESS ="0x2222222222222222222222222222222222222222"

export const liveAudit = {
  configured: true,
  network: "testnet",
  topicId: "0.0.7654321",
  events: [
    {
      sequenceNumber: 12,
      consensusTimestamp: "1764928800.000000001",
      envelope: {
        v: 1,
        ts: "2026-12-05T10:00:00.000Z",
        event: { type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: -3.5 },
      },
    },
    {
      sequenceNumber: 11,
      consensusTimestamp: "1764928700.000000001",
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
      consensusTimestamp: "1764928600.000000001",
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
      consensusTimestamp: "1764928500.000000001",
      envelope: {
        v: 1,
        ts: "2026-12-05T09:50:00.000Z",
        event: { type: "policy_decision", action: "open_hedge", decision: "deny", reason: "over_order_cap" },
      },
    },
  ],
}

export const unconfiguredAudit = { configured: false, network: "testnet", topicId: null, events: [] }
