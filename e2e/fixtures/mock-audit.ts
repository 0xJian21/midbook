import type { Page } from "@playwright/test"

// Mocks GET /api/audit. Nothing reaches Hedera or HashScan.
export async function mockAudit(page: Page, response: unknown | "fail" | "abort") {
  await page.route("**/api/audit", (route) => {
    if (response === "abort") return route.abort()
    if (response === "fail") return route.fulfill({ status: 500, body: "boom" })
    return route.fulfill({ json: response })
  })
}

const ADDRESS = "0x2222222222222222222222222222222222222222"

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
  ],
}

export const unconfiguredAudit = { configured: false, network: "testnet", topicId: null, events: [] }
