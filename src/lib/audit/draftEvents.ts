import type { AuditEvent } from "./audit"
import type { DraftEvent } from "../draft"

export type DraftAuditEvent = Extract<AuditEvent, { type: "draft_event" }>

// One audit event per M4 draft event. M4 emits "drafted" even when the M6 verdict is deny, so a
// drafted event with a deny decision becomes one "denied" audit event, never drafted plus denied.
export function toDraftAuditEvent(e: DraftEvent, scope: "demo" | "live"): DraftAuditEvent {
  const { draft } = e
  const deny = draft.decision.kind === "deny"
  const kind = e.type === "drafted" && deny ? "denied" : e.type
  return {
    type: "draft_event",
    eventId: `${draft.id}:${kind}`,
    kind,
    underlying: draft.underlying,
    market: draft.market,
    side: draft.side,
    notionalUsd: draft.notionalUsd,
    decision: draft.decision.kind,
    reason: draft.decision.kind === "deny" ? draft.decision.reason : draft.decision.rule,
    scope,
  }
}
