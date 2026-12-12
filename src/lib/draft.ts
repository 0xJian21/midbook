// Pure hedge-fix drafts. A draft is a proposal plus the M6 policy verdict on it.
// Nothing here executes, reads the clock or does I/O; only the intent id is random. Approving only records a decision.
import { size as formatSize, pct } from "./format.ts"
import { driftPct, formatUsd, type HedgeGroup } from "./hedge.ts"
import { DEFAULT_POLICY_CONFIG, type PolicyConfig } from "./policy/config.ts"
import { INITIAL_POLICY_STATE, evaluateOrder, type Decision, type PolicyState } from "./policy/policy.ts"

export type DraftStatus = "drafted" | "approved" | "rejected"

export type Draft = {
  id: string
  underlying: string
  // "sell" adds to the perp short. "buy" reduces it (reduce-only).
  side: "sell" | "buy"
  // Coin units, rounded to the market's size precision.
  size: number
  market: string
  notionalUsd: number
  driftBefore: number
  driftAfter: number
  decision: Decision
  status: DraftStatus
  createdAt: number
  // Set when approved or rejected. Missing on drafted drafts and on older stored records.
  decidedAt?: number
}

export type DraftEvent = { type: DraftStatus; draft: Draft }

// The hook point for the M8 audit log. Called on draft, approve and reject.
export type OnDraftEvent = (e: DraftEvent) => void

// Used when the market carries no szDecimals. M7 must re-round to the market's szDecimals.
const FALLBACK_SZ_DECIMALS = 4

const round = (x: number, decimals: number) => Number(x.toFixed(decimals))

// The intent id is `<underlying>-<53 random bits>`, not the clock: whoever posts an id's drafted
// event first gets its approval token, so a guessable id could be claimed first by someone else.
export function intentId(underlying: string): string {
  const [hi, lo] = crypto.getRandomValues(new Uint32Array(2))
  return `${underlying}-${(hi & 0x1fffff) * 2 ** 32 + lo}`
}

export function draftHedgeFix(
  group: HedgeGroup,
  config: PolicyConfig = DEFAULT_POLICY_CONFIG,
  policyState: PolicyState = INITIAL_POLICY_STATE,
  now: number,
  // Optional (the console's testnet order size): state the fix at this notional instead of the full gap. Still M6-checked.
  fixedNotionalUsd?: number,
): Draft | null {
  // A spot balance with no perp short yet is fully unhedged: the fix opens the short (drift 100%).
  if (!group.spot || group.mark === null) return null
  if (group.perp && (!group.hedged || group.drift === null)) return null
  const spotTotal = Number(group.spot.total)
  const perpShort = group.perp ? Math.abs(Number(group.perp.szi)) : 0
  const mark = group.mark
  const driftBefore = group.perp ? group.drift : 100
  if (driftBefore === null || ![spotTotal, perpShort, mark, driftBefore].every(Number.isFinite) || mark <= 0 || spotTotal <= 0) return null

  // Positive gap: under-hedged, sell more perp. Negative: over-hedged, buy back.
  const gap = spotTotal - perpShort
  const sizeCoins = round(fixedNotionalUsd === undefined ? Math.abs(gap) : fixedNotionalUsd / mark, group.szDecimals ?? FALLBACK_SZ_DECIMALS)
  if (sizeCoins === 0) return null

  const side = gap > 0 ? "sell" : "buy"
  const newShort = side === "sell" ? perpShort + sizeCoins : perpShort - sizeCoins
  const driftAfter = driftPct(spotTotal * mark, newShort * mark)
  if (driftAfter === null || !Number.isFinite(driftAfter)) return null

  const notionalUsd = sizeCoins * mark
  const { decision } = evaluateOrder(policyState, config, {
    status: "ok",
    venue: "hyperliquid",
    market: group.underlying,
    notionalUsd,
    now,
  })
  return {
    id: intentId(group.underlying),
    underlying: group.underlying,
    side,
    size: sizeCoins,
    market: group.underlying,
    notionalUsd,
    driftBefore,
    driftAfter,
    decision,
    status: "drafted",
    createdAt: now,
  }
}

// Only a drafted draft with an allow decision can be approved. Anything else comes back unchanged.
export function decide(draft: Draft, to: "approved" | "rejected", now: number): Draft {
  if (draft.status !== "drafted") return draft
  // M6 already decided a denied intent: it can be neither approved nor rejected.
  if (draft.decision.kind !== "allow") return draft
  return { ...draft, status: to, decidedAt: now }
}

export function decideAndEmit(draft: Draft, to: "approved" | "rejected", now: number, onEvent?: OnDraftEvent): Draft {
  const next = decide(draft, to, now)
  if (next !== draft) onEvent?.({ type: next.status, draft: next })
  return next
}

const M6_APPROVAL = "It needs explicit human approval."

const usd0 = (x: number) => "$" + x.toLocaleString("en-US")

// The one place that words an M6 reason code for people. The on-chain message stays as the code.
export function reasonLabel(code: string, config: PolicyConfig = DEFAULT_POLICY_CONFIG): string {
  if (code === "within_caps") return "within caps"
  if (code === "over_order_cap") return `over the ${usd0(config.maxOrderUsd)} per-order cap`
  if (code === "over_day_cap") return `over the ${usd0(config.maxDayUsd)} per-day cap`
  return code.replaceAll("_", " ")
}

export function ruleLine(decision: Decision, config: PolicyConfig = DEFAULT_POLICY_CONFIG): string {
  if (decision.kind === "deny") {
    // M4 display text. decision.message stays M6's verdict; the card never promises an approval path.
    if (decision.reason === "over_order_cap") {
      return `Over the per-order cap of ${formatUsd(config.maxOrderUsd)}, so Midbook won't put this intent up for approval.`
    }
    if (decision.reason === "over_day_cap") {
      return `Over the per-day cap of ${formatUsd(config.maxDayUsd)}, so Midbook won't put this intent up for approval.`
    }
    return decision.message.replace(` ${M6_APPROVAL}`, "")
  }
  if (decision.rule === "within_caps") {
    return `Allowed by: ${reasonLabel(decision.rule, config)} (${usd0(config.maxOrderUsd)} per order, ${usd0(config.maxDayUsd)} per day)`
  }
  return `Allowed by: ${decision.rule}`
}

export function describeDraft(d: Draft): string {
  const verb = d.side === "sell" ? "Sell" : "Buy"
  const reduce = d.side === "buy" ? " (reduce-only)" : ""
  return `${verb} ${formatSize(d.size)} ${d.market} perp${reduce}, about ${formatUsd(d.notionalUsd)}, to cut drift from ${pct(d.driftBefore)} to ${pct(d.driftAfter)}`
}
