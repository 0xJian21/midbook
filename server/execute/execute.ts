// M7: execute ONE approved intent as one marketable IOC perp order on Hyperliquid TESTNET.
// Every gate fails closed and every refusal is a fixed code. Nothing here logs.
import { AuditError, INTENT_ID_RE, validateEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import type { ExecuteRefusal, ExecuteReply } from "../../src/lib/execute.ts"
import { DEFAULT_POLICY_CONFIG } from "../../src/lib/policy/config.ts"
import { evaluateOrder } from "../../src/lib/policy/policy.ts"
import type { AuditService } from "../hcs/service.ts"
import {
  HlError,
  buildOrder,
  marketableOrder,
  perpMarket,
  postExchange,
  readOrderOutcome,
  signL1,
  type OrderOutcome,
  type TypedDataSigner,
} from "../hl/exchange.ts"
import type { FreezeStore } from "./freeze.ts"
import { LedgerUnreadable, MAX_ORDER_USD, type Ledger } from "./ledger.ts"

export type ExecuteDeps = {
  audit: AuditService
  ledger: Ledger
  freeze: FreezeStore
  signer: TypedDataSigner
  fetch: typeof globalThis.fetch
  now: () => number
}

const refuse = (error: ExecuteRefusal): ExecuteReply => ({ ok: false, error })
const BODY_KEYS = ["eventId", "market", "notionalUsd", "scope", "side", "underlying"]

class Refusal extends Error {
  readonly code: ExecuteRefusal
  constructor(code: ExecuteRefusal) {
    super(code)
    this.code = code
  }
}

// The submitted args, normalised exactly as the approved draft_event was (validateEvent rounds the
// notional), so the two can be compared field by field.
function approvalFor(body: unknown): { intentId: string; expected: AuditEvent } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Refusal("invalid_request")
  const b = body as Record<string, unknown>
  if (Object.keys(b).sort().join() !== BODY_KEYS.join()) throw new Refusal("invalid_request")
  const id = typeof b.eventId === "string" && b.eventId.endsWith(":approved") ? b.eventId.slice(0, -":approved".length) : ""
  if (!INTENT_ID_RE.test(id) || !(typeof b.notionalUsd === "number" && b.notionalUsd > 0)) throw new Refusal("invalid_request")
  try {
    const expected = validateEvent({ type: "draft_event", kind: "approved", decision: "allow", reason: "within_caps", ...b })
    return { intentId: id, expected }
  } catch (e) {
    if (e instanceof AuditError) throw new Refusal("invalid_request")
    throw e
  }
}

async function run(body: unknown, deps: ExecuteDeps): Promise<ExecuteReply> {
  // 0. The emergency freeze comes first: before any approval or ledger lookup, and before the signer or Hyperliquid.
  // It touches nothing, so a frozen refusal consumes nothing and the same approved intent can run after an unfreeze.
  if (deps.freeze.get().frozen) throw new Refusal("frozen")
  const { intentId, expected } = approvalFor(body)
  if (expected.type !== "draft_event") throw new Refusal("invalid_request")

  // 1. This process recorded the approval, with identical fields, and never a denial or a rejection.
  if (deps.ledger.executed(intentId)) throw new Refusal("duplicate")
  if (await deps.audit.recorded(`${intentId}:denied`)) throw new Refusal("denied")
  if (await deps.audit.recorded(`${intentId}:rejected`)) throw new Refusal("not_approved")
  const approved = await deps.audit.recorded(expected.eventId)
  if (approved === null) throw new Refusal("not_approved")
  if (JSON.stringify(approved) !== JSON.stringify(expected)) throw new Refusal("not_approved")

  // 2. M6 again, server-side, on the exact args and this server's own day usage.
  const now = deps.now()
  const { decision } = evaluateOrder(
    { day: new Date(now).toISOString().slice(0, 10), dayNotionalUsd: deps.ledger.usedToday(now), frozen: false },
    DEFAULT_POLICY_CONFIG,
    { status: "ok", venue: "hyperliquid", market: expected.market, notionalUsd: expected.notionalUsd, now },
  )
  if (decision.kind === "deny") {
    const r = decision.reason
    throw new Refusal(r === "over_order_cap" || r === "over_day_cap" ? r : "policy_denied")
  }

  // 3. One marketable IOC from the testnet mid. The worst case must fit the approval and the caps.
  const isBuy = expected.side === "buy"
  const m = await perpMarket(expected.market, deps.fetch)
  const o = marketableOrder(m.mid, isBuy, expected.notionalUsd, m.szDecimals)
  if (o.size <= 0) throw new Refusal("size_zero")
  if (o.worstCaseUsd > expected.notionalUsd) throw new Refusal("over_approved")
  if (o.worstCaseUsd > MAX_ORDER_USD) throw new Refusal("over_order_cap")
  // A buy reduces the hedge's perp short, so it is reduce-only (as the intent card says).
  const action = buildOrder({ asset: m.asset, isBuy, price: o.price, size: o.size, reduceOnly: isBuy })

  // The freeze can be set during the awaits above (audit, market read). Check it again here, with no await between
  // this check, the reservation and the start of signing, so a freeze set before this point always wins.
  if (deps.freeze.get().frozen) throw new Refusal("frozen")
  const reserved = deps.ledger.reserve(intentId, o.worstCaseUsd, now)
  if (reserved) throw new Refusal(reserved)

  // 4 and 5. Testnet guard, sign, post. If signing fails nothing left the server, so the reservation goes.
  let signed
  try {
    signed = await signL1(deps.signer, action, now)
    // Signing awaits too: one last check before anything leaves the server. Nothing was posted, so release.
    if (deps.freeze.get().frozen) throw new Refusal("frozen")
  } catch (e) {
    deps.ledger.release(intentId, o.worstCaseUsd, now)
    throw e
  }
  let outcome: OrderOutcome
  try {
    outcome = readOrderOutcome(await postExchange(signed, deps.fetch))
  } catch (e) {
    // The order may or may not have landed: keep the reservation, report unknown.
    if (e instanceof HlError && e.code === "exchange_unreachable") return { ok: true, status: "error", error: "exchange_unreachable" }
    throw e
  }
  if (outcome.status === "error") return { ok: true, ...outcome }

  // 6. One audit event through the shared service. The order stands even if the audit post fails.
  const posted = await deps.audit.post({
    type: "executed",
    intentId,
    underlying: expected.underlying,
    market: expected.market,
    side: expected.side,
    notionalUsd: expected.notionalUsd,
    orderId: outcome.orderId,
    fill: outcome.status,
    scope: "testnet",
  })
  const audit = posted.ok
    ? { audit: { sequenceNumber: posted.sequenceNumber, consensusTimestamp: posted.consensusTimestamp, envelope: { v: 1, ts: posted.ts, event: posted.event } } }
    : {}
  return { ok: true, ...outcome, ...audit }
}

const HL_REFUSALS = new Set<string>(["mainnet_blocked", "market_unavailable", "signer_unavailable"])

// Never throws, never echoes an error's text.
export async function executeIntent(body: unknown, deps: ExecuteDeps): Promise<ExecuteReply> {
  try {
    return await run(body, deps)
  } catch (e) {
    if (e instanceof Refusal) return refuse(e.code)
    if (e instanceof LedgerUnreadable) return refuse("ledger_unavailable")
    if (e instanceof HlError && HL_REFUSALS.has(e.code)) return refuse(e.code as ExecuteRefusal)
    return refuse("internal_error")
  }
}
