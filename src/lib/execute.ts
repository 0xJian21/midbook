// Browser side of M7 execution: fetch only, no keys. The server re-checks everything.
// Call requestExecute only from the Confirm click, never from render or an effect.
import { validateEvent } from "./audit/audit"
import type { AuditListItem } from "./audit/client"
import { toDraftAuditEvent } from "./audit/draftEvents"
import type { Draft } from "./draft"

export const DEMO_SIGNER_LABEL =
  "Placed on Hyperliquid testnet by Midbook's testnet signer, for this one order. No real funds move."

// The exact M6-checked args of an approved intent, plus its approved audit event id.
export type ExecuteBody = {
  eventId: string
  underlying: string
  market: string
  side: "sell" | "buy"
  notionalUsd: number
  scope: "demo" | "live"
}

// Fixed codes only. Refusals happen before anything is signed.
export type ExecuteRefusal =
  | "forbidden"
  | "rate_limited"
  | "unsupported_media_type"
  | "body_too_large"
  | "invalid_request"
  | "not_configured"
  | "frozen"
  | "not_approved"
  | "denied"
  | "policy_denied"
  | "over_order_cap"
  | "over_day_cap"
  | "duplicate"
  | "size_zero"
  | "over_approved"
  | "market_unavailable"
  | "signer_unavailable"
  | "ledger_unavailable"
  | "mainnet_blocked"
  | "internal_error"

export type ExchangeError = "no_match" | "insufficient_margin" | "exchange_rejected" | "exchange_unreachable"

export type ExecuteResult =
  | { ok: true; status: "filled"; orderId: number; filledSize: string; avgPrice: string }
  | { ok: true; status: "resting"; orderId: number }
  | { ok: true; status: "error"; error: ExchangeError }
  | { ok: false; error: ExecuteRefusal }

// The server also returns the posted audit row (closed fields, no address) so the panel shows it at once.
export type ExecuteReply = ExecuteResult & { audit?: AuditListItem }

export function executeBody(draft: Draft, scope: "demo" | "live"): ExecuteBody {
  const e = toDraftAuditEvent({ type: "approved", draft }, scope)
  return { eventId: e.eventId, underlying: e.underlying, market: e.market, side: e.side, notionalUsd: e.notionalUsd, scope }
}

const REFUSAL_WORDS: Record<ExecuteRefusal | ExchangeError, string> = {
  forbidden: "Refused: the request did not come from this console.",
  rate_limited: "Refused: too many execute requests. Wait a minute and try again.",
  unsupported_media_type: "Refused: the request was not JSON.",
  body_too_large: "Refused: the request was too large.",
  invalid_request: "Refused: the intent's details were not valid.",
  not_configured: "Execution is not available on this server.",
  frozen: "Refused: the agent is frozen. Nothing was sent. Unfreeze it in Settings → Permissions to execute.",
  not_approved: "Refused: this server has no recorded approval for this intent. Approve a fresh intent and try again.",
  denied: "Refused: this intent was denied by policy, so it can never execute.",
  policy_denied: "Refused: the policy check on the server denied this intent.",
  over_order_cap: "Refused: over the $500 per-order cap.",
  over_day_cap: "Refused: over the $2,000 per-day cap.",
  duplicate: "Refused: this intent has already been executed.",
  size_zero: "Refused: the order size rounds to zero at the current price.",
  over_approved: "Refused: the order would cost more than the approved notional.",
  market_unavailable: "Refused: the testnet market or price is unavailable.",
  signer_unavailable: "Refused: the demo signer is not configured on this server.",
  ledger_unavailable: "Refused: the execution ledger could not be read.",
  mainnet_blocked: "Refused: only Hyperliquid testnet is allowed.",
  internal_error: "Refused: something went wrong on the server. Nothing was sent.",
  no_match: "Not filled: the IOC order found no match at its limit price.",
  insufficient_margin: "Not filled: the testnet account has insufficient margin.",
  exchange_rejected: "Not filled: Hyperliquid testnet rejected the order.",
  exchange_unreachable: "Unknown: Hyperliquid testnet did not answer. Check the testnet account before trying again.",
}

export function resultWords(r: ExecuteResult, market: string): string {
  if (!r.ok || r.status === "error") return REFUSAL_WORDS[r.error] ?? REFUSAL_WORDS.internal_error
  if (r.status === "resting") return `Order ${r.orderId} is resting on testnet.`
  return `Filled ${r.filledSize} ${market} at ${r.avgPrice} on testnet, order ${r.orderId}.`
}

const isCode = (x: unknown): x is ExecuteRefusal | ExchangeError => typeof x === "string" && Object.hasOwn(REFUSAL_WORDS, x)

// Untrusted reply in, a typed result out. Anything unexpected reads as internal_error.
export function readReply(status: number, body: unknown): ExecuteReply {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>
  if (status === 200 && b.ok === true) {
    const audit = readAudit(b.audit)
    const extra = audit ? { audit } : {}
    if (b.status === "filled" && Number.isSafeInteger(b.orderId) && typeof b.filledSize === "string" && typeof b.avgPrice === "string") {
      return { ok: true, status: "filled", orderId: b.orderId as number, filledSize: b.filledSize, avgPrice: b.avgPrice, ...extra }
    }
    if (b.status === "resting" && Number.isSafeInteger(b.orderId)) return { ok: true, status: "resting", orderId: b.orderId as number, ...extra }
    if (b.status === "error" && isCode(b.error)) return { ok: true, status: "error", error: b.error as ExchangeError }
  }
  if (b.ok === false && isCode(b.error)) return { ok: false, error: b.error as ExecuteRefusal }
  return { ok: false, error: "internal_error" }
}

function readAudit(x: unknown): AuditListItem | undefined {
  const a = x as { sequenceNumber?: unknown; consensusTimestamp?: unknown; envelope?: { ts?: unknown; event?: unknown } } | null
  const ts = a?.envelope?.ts
  if (typeof a !== "object" || a === null || !Number.isSafeInteger(a.sequenceNumber) || typeof ts !== "string") return undefined
  try {
    return {
      sequenceNumber: a.sequenceNumber as number,
      consensusTimestamp: typeof a.consensusTimestamp === "string" ? a.consensusTimestamp : null,
      envelope: { v: 1, ts, event: validateEvent(a.envelope?.event) },
    }
  } catch {
    return undefined
  }
}

export async function requestExecute(draft: Draft, scope: "demo" | "live"): Promise<ExecuteReply> {
  try {
    const res = await fetch("/api/execute", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(executeBody(draft, scope)),
    })
    return readReply(res.status, await res.json().catch(() => null))
  } catch {
    return { ok: true, status: "error", error: "exchange_unreachable" }
  }
}
