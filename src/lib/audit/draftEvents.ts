import type { AuditEvent } from "./audit"
import type { DraftEvent } from "../draft"
import { DEFAULT_POLICY_CONFIG } from "../policy/config.ts"
import { evaluateOrder, INITIAL_POLICY_STATE } from "../policy/policy.ts"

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

// A decision (approved or rejected) is only recorded for an intent M6 allowed. Drafted and denied
// events are always recordable. The M6 order checks (venue, market, per-order cap) are re-run here
// from the event's own market and notional, so a client or callback cannot claim an allow that M6
// would deny. The per-day cap needs the day's running total, which an audit event does not carry,
// so it is not re-checked here: the console and the bot already enforce it when they draft.
export function isRecordableDraftEvent(e: DraftAuditEvent, now: number): boolean {
  if (e.kind !== "approved" && e.kind !== "rejected") return true
  if (e.decision !== "allow" || e.reason !== "within_caps") return false
  const v = evaluateOrder(INITIAL_POLICY_STATE, DEFAULT_POLICY_CONFIG, {
    status: "ok",
    venue: "hyperliquid",
    market: e.market,
    notionalUsd: e.notionalUsd,
    now,
  })
  return v.decision.kind === "allow"
}
