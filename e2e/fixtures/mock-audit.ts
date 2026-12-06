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
// real server would; posted bodies are collected so tests can count and inspect them. Like the real
// server, a drafted allow intent gets an approval token in its reply and an approved event without
// that token in the x-midbook-approval header is refused with 403 (and not collected).
const sortKeys = (x: unknown): unknown =>
  Array.isArray(x)
    ? x.map(sortKeys)
    : typeof x === "object" && x !== null
      ? Object.fromEntries(
          Object.entries(x)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, v]) => [k, sortKeys(v)]),
        )
      : x

// Also mocks the testnet mirror node: each posted message is served back at its sequence number, byte for byte as
// the server would have posted it, unless a test tampers with it.
export async function mockAuditPosting(page: Page) {
  const posts: Record<string, unknown>[] = []
  const onChain = new Map<number, string>()
  await page.route("https://testnet.mirrornode.hedera.com/**", (route) => {
    const seq = Number(route.request().url().split("/").at(-1))
    const text = onChain.get(seq)
    if (text === undefined) return route.fulfill({ status: 404, json: { _status: { messages: [{ message: "Not found" }] } } })
    return route.fulfill({ json: { message: Buffer.from(text).toString("base64"), consensus_timestamp: "1796333310.423143295", sequence_number: seq } })
  })
  const tokens = new Map<string, string>()
  const approvalHeaders: (string | undefined)[] = []
  await page.route("**/api/audit", (route) => {
    const req = route.request()
    if (req.method() === "GET") {
      return route.fulfill({ json: { configured: true, network: "testnet", topicId: "0.0.7654321", events: [] } })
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
    onChain.set(100 + posts.length, JSON.stringify(sortKeys({ v: 1, ts: "2026-12-05T10:00:00.000Z", ...event })))
    const approvalToken = event.kind === "drafted" ? `tok-${posts.length}-${"a".repeat(40)}` : undefined
    if (approvalToken) tokens.set(base, approvalToken)
    return route.fulfill({
      json: {
        ...(approvalToken ? { approvalToken } : {}),
        ok: true,
        topicId: "0.0.7654321",
        sequenceNumber: 100 + posts.length,
        consensusTimestamp: null,
        ts: "2026-12-05T10:00:00.000Z",
        event,
      },
    })
  })
  return Object.assign(posts, { approvalHeaders, onChain })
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
