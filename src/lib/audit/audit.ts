// Pure audit-event schema and serialiser. No I/O, no clock reads: the caller passes `now`.

import type { Decision, DenyReason } from "../policy/policy"

type AllowRule = Extract<Decision, { kind: "allow" }>["rule"]

export const AUDIT_SCHEMA_VERSION = 1
export const MAX_MESSAGE_BYTES = 1024

export const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/
// Short, free-text-free strings only (enums and identifiers).
export const SHORT_RE = /^[a-z0-9_.: -]{1,80}$/i
const TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

export type AuditEvent =
  | {
      type: "group_detected"
      address: string
      underlying: string
      spotNotionalUsd: number
      perpShortNotionalUsd: number
    }
  | { type: "drift_alert"; address: string; underlying: string; driftPct: number }
  | { type: "explain_generated"; address: string; underlying: string; source: "llm" | "rules" }
  | {
      type: "policy_decision"
      action: string
      decision: "allow" | "deny" | "freeze"
      reason: string
    }
  | {
      type: "draft_event"
      eventId: string
      kind: DraftEventKind
      underlying: string
      market: string
      side: "sell" | "buy"
      notionalUsd: number
      decision: "allow" | "deny"
      reason: string
      scope: "demo" | "live"
    }
  | {
      // One M7 order placed on Hyperliquid testnet for an approved intent. Closed fields only.
      type: "executed"
      intentId: string
      underlying: string
      market: string
      side: "sell" | "buy"
      notionalUsd: number
      orderId: number
      fill: "filled" | "resting"
      scope: "testnet"
    }
  | {
      // One chat session's decision trail, anchored: the SHA-256 of the trail (kept in the browser) and its counts.
      type: "session_ledger"
      sessionId: string
      trailHash: string
      news: number
      markets: number
      tools: number
      maxOrderUsd: number
      driftPct: number
    }

export type DraftEventKind = "drafted" | "denied" | "approved" | "rejected"

// The only reasons a draft_event may carry: the M6 allow rules and deny reason codes. Copied from
// the policy types; `satisfies` makes a code added to or removed from them fail typecheck.
export const DRAFT_REASON_CODES = {
  within_caps: true,
  tool_allowlisted: true,
  no_secret_request: true,
  over_order_cap: true,
  over_day_cap: true,
  venue_not_allowed: true,
  market_not_allowed: true,
  tool_not_allowed: true,
  timeout: true,
  error: true,
  missing_data: true,
  invalid_data: true,
  frozen: true,
  permission_escalation: true,
  key_request: true,
} as const satisfies Record<DenyReason | AllowRule, true>

// `<underlying>-<ms timestamp>:<kind>`, as built by the draft mapper.
const DRAFT_ID_RE = /^[A-Za-z0-9]{1,20}-\d{1,16}:(drafted|denied|approved|rejected)$/
const SYMBOL_RE = /^[A-Za-z0-9]{1,20}$/
// `<underlying>-<ms timestamp>`, a draft id without its kind.
export const INTENT_ID_RE = /^[A-Za-z0-9]{1,20}-\d{1,16}$/

export type AuditEnvelope = { v: number; ts: string; event: AuditEvent }

export type AuditErrorCode = "invalid_event" | "invalid_ts" | "too_large"

export class AuditError extends Error {
  code: AuditErrorCode
  constructor(code: AuditErrorCode) {
    super(code)
    this.name = "AuditError"
    this.code = code
  }
}

type Field =
  | "address"
  | "short"
  | "symbol"
  | "draft_id"
  | "draft_reason"
  | "usd"
  | "pct"
  | "llm_rules"
  | "decision"
  | "draft_kind"
  | "side"
  | "allow_deny"
  | "scope"
  | "intent_id"
  | "order_id"
  | "fill"
  | "testnet"
  | "sha256"
  | "count"

const FIELDS: Record<AuditEvent["type"], Record<string, Field>> = {
  group_detected: {
    address: "address",
    underlying: "short",
    spotNotionalUsd: "usd",
    perpShortNotionalUsd: "usd",
  },
  drift_alert: { address: "address", underlying: "short", driftPct: "pct" },
  explain_generated: { address: "address", underlying: "short", source: "llm_rules" },
  policy_decision: { action: "short", decision: "decision", reason: "short" },
  draft_event: {
    eventId: "draft_id",
    kind: "draft_kind",
    underlying: "symbol",
    market: "symbol",
    side: "side",
    notionalUsd: "usd",
    decision: "allow_deny",
    reason: "draft_reason",
    scope: "scope",
  },
  executed: {
    intentId: "intent_id",
    underlying: "symbol",
    market: "symbol",
    side: "side",
    notionalUsd: "usd",
    orderId: "order_id",
    fill: "fill",
    scope: "testnet",
  },
  session_ledger: {
    sessionId: "short",
    trailHash: "sha256",
    news: "count",
    markets: "count",
    tools: "count",
    maxOrderUsd: "usd",
    driftPct: "pct",
  },
}

// Adding 0 turns -0 into 0.
const round2 = (x: number) => Math.round(x * 100) / 100 + 0

function checkField(kind: Field, v: unknown): unknown {
  switch (kind) {
    case "address":
      if (typeof v === "string" && ADDRESS_RE.test(v)) return v
      break
    case "short":
      if (typeof v === "string" && SHORT_RE.test(v)) return v
      break
    case "symbol":
      if (typeof v === "string" && SYMBOL_RE.test(v)) return v
      break
    case "draft_id":
      if (typeof v === "string" && DRAFT_ID_RE.test(v)) return v
      break
    case "draft_reason":
      if (typeof v === "string" && Object.hasOwn(DRAFT_REASON_CODES, v)) return v
      break
    case "usd":
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) return round2(v)
      break
    case "pct":
      if (typeof v === "number" && Number.isFinite(v)) return round2(v)
      break
    case "llm_rules":
      if (v === "llm" || v === "rules") return v
      break
    case "decision":
      if (v === "allow" || v === "deny" || v === "freeze") return v
      break
    case "draft_kind":
      if (v === "drafted" || v === "denied" || v === "approved" || v === "rejected") return v
      break
    case "side":
      if (v === "sell" || v === "buy") return v
      break
    case "allow_deny":
      if (v === "allow" || v === "deny") return v
      break
    case "scope":
      if (v === "demo" || v === "live") return v
      break
    case "intent_id":
      if (typeof v === "string" && INTENT_ID_RE.test(v)) return v
      break
    case "order_id":
      if (Number.isSafeInteger(v) && (v as number) >= 0) return v
      break
    case "fill":
      if (v === "filled" || v === "resting") return v
      break
    case "testnet":
      if (v === "testnet") return v
      break
    case "sha256":
      if (typeof v === "string" && /^[0-9a-f]{64}$/.test(v)) return v
      break
    case "count":
      if (Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 10_000) return v
      break
  }
  throw new AuditError("invalid_event")
}

// Validates an untrusted object against the schema and returns a normalised copy.
export function validateEvent(input: unknown): AuditEvent {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new AuditError("invalid_event")
  }
  const obj = input as Record<string, unknown>
  const type = obj.type
  if (typeof type !== "string" || !Object.hasOwn(FIELDS, type)) throw new AuditError("invalid_event")
  const spec = FIELDS[type as AuditEvent["type"]]
  const allowed = new Set(["type", ...Object.keys(spec)])
  if (Object.keys(obj).some((k) => !allowed.has(k))) throw new AuditError("invalid_event")
  const out: Record<string, unknown> = { type }
  for (const [key, kind] of Object.entries(spec)) out[key] = checkField(kind, obj[key])
  // A draft_event id ends in the event's own kind.
  if (type === "draft_event" && !(out.eventId as string).endsWith(`:${out.kind as string}`)) {
    throw new AuditError("invalid_event")
  }
  return out as AuditEvent
}

export function sortKeys(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(sortKeys)
  if (typeof x === "object" && x !== null) {
    return Object.fromEntries(
      Object.entries(x)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sortKeys(v)]),
    )
  }
  return x
}

export function assertMessageSize(text: string): void {
  if (new TextEncoder().encode(text).length > MAX_MESSAGE_BYTES) throw new AuditError("too_large")
}

export function serializeAuditEvent(event: AuditEvent, now: Date): string {
  const valid = validateEvent(event)
  if (Number.isNaN(now.getTime())) throw new AuditError("invalid_ts")
  const text = JSON.stringify(sortKeys({ v: AUDIT_SCHEMA_VERSION, ts: now.toISOString(), ...valid }))
  assertMessageSize(text)
  return text
}

// Untrusted text in, envelope or null out. Never throws.
export function parseAuditMessage(text: string): AuditEnvelope | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null
  const { v, ts, ...rest } = raw as Record<string, unknown>
  if (v !== AUDIT_SCHEMA_VERSION) return null
  if (typeof ts !== "string" || !TS_RE.test(ts) || Number.isNaN(Date.parse(ts))) return null
  try {
    return { v, ts, event: validateEvent(rest) }
  } catch (e) {
    if (e instanceof AuditError) return null
    throw e
  }
}
