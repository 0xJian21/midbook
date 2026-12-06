import { reasonLabel } from "../draft"
import { formatUsd } from "../hedge"
import type { AuditEvent } from "./audit"

const DECISIONS = { allow: "allowed", deny: "denied", freeze: "frozen" } as const

// The human-readable body shown next to an audit event's badge, for demo and live rows alike.
export function summary(e: AuditEvent): string {
  switch (e.type) {
    case "group_detected":
      return `${e.underlying}: spot ${formatUsd(e.spotNotionalUsd)}, perp short ${formatUsd(e.perpShortNotionalUsd)}`
    case "drift_alert":
      return `${e.underlying} drift ${e.driftPct.toFixed(2)}%`
    case "explain_generated":
      return `${e.underlying} explained (${e.source})`
    case "policy_decision": {
      const action = e.action.replaceAll("_", " ")
      return `${action.charAt(0).toUpperCase()}${action.slice(1)} ${DECISIONS[e.decision]}: ${reasonLabel(e.reason)}`
    }
    case "draft_event":
      // The badge names the kind; the on-chain reason is a code, shown here as its label.
      return `${e.underlying} ${e.side} ${formatUsd(e.notionalUsd)} (${reasonLabel(e.reason)})`
    case "executed":
      return `${e.underlying} ${e.side} ${formatUsd(e.notionalUsd)}, order ${e.orderId} ${e.fill}`
    case "session_ledger":
      return `Decision trail ${e.trailHash.slice(0, 10)}…: ${e.news} news, ${e.markets} markets, ${e.tools} tool reads`
  }
}
