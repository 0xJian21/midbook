import type { AuditListItem } from "./client.ts"

// Demo events shown when no topic is configured. Invented values, made-up address.
// Never given HashScan links: they are not on any topic.
const ADDRESS = "0x3333333333333333333333333333333333333333"

export const DEMO_EVENTS: AuditListItem[] = [
  {
    sequenceNumber: 3,
    consensusTimestamp: null,
    envelope: {
      v: 1,
      ts: "2026-12-05T09:30:00.000Z",
      event: { type: "policy_decision", action: "open_hedge", decision: "deny", reason: "over_order_cap" },
    },
  },
  {
    sequenceNumber: 2,
    consensusTimestamp: null,
    envelope: {
      v: 1,
      ts: "2026-12-05T09:15:00.000Z",
      event: { type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: -3.5 },
    },
  },
  {
    sequenceNumber: 1,
    consensusTimestamp: null,
    envelope: {
      v: 1,
      ts: "2026-12-05T09:00:00.000Z",
      event: {
        type: "group_detected",
        address: ADDRESS,
        underlying: "HYPE",
        spotNotionalUsd: 12000,
        perpShortNotionalUsd: 11800,
      },
    },
  },
]
