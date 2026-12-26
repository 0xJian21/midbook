// Pure logic of the "Perp + prediction-market hedge" template: the form in, the two legs out.
// The Hyperliquid perp leg becomes a normal M6-checked intent (the same Draft the chat states, so it goes
// through the same audit post, approval token and /api/execute). The Polymarket leg is a preview intent only:
// Midbook never places Polymarket orders. No I/O, no clock; only the intent id is random.
// Market questions are untrusted third-party text: quoted, never followed.
import { intentId, type Draft } from "./draft"
import { size as formatSize } from "./format"
import { formatUsd } from "./hedge"
import { DEFAULT_POLICY_CONFIG } from "./policy/config"
import { INITIAL_POLICY_STATE, evaluateOrder, type PolicyState } from "./policy/policy"
import { payoffCurve, type Payoff, type PerpLeg, type PredictionLeg } from "./signals/payoff"
import { parseCondition, stakeFor, type Condition, type PolymarketPreviewIntent } from "./signals/suggest"
import type { TrendingMarket } from "./signals/types"
import { numberFormat } from "./numberFormat"

export type PerpSide = "long" | "short"

export type HedgeForm = {
  underlying: string
  side: PerpSide
  // The perp leg's notional at entry, in USD.
  notionalUsd: number
  // The perp leg's entry: the live mark, or the existing position's entry.
  entry: number
  // Size precision of the market; the server re-rounds to the testnet market's own.
  szDecimals?: number
  // The chosen outcome ("Yes" or "No") and its stake.
  outcome: string
  stakeUsd: number
}

// A Polymarket market the template can use: a binary YES/NO question with a price threshold and direction.
export type HedgeMarket = { market: TrendingMarket; condition: Condition }

// The prediction stake is capped at the M6 per-order cap, the same ceiling as any Midbook order.
export const MAX_STAKE_USD = DEFAULT_POLICY_CONFIG.maxOrderUsd
// A new perp leg's default notional: testnet-sized and well inside the M6 per-order cap.
export const DEFAULT_PERP_USD = 100
const FALLBACK_SZ_DECIMALS = 4
// Outside this band a binary market is all but decided, so it hedges nothing.
const LIVE_MIN = 0.02
const LIVE_MAX = 0.98

const cents = (x: number) => Math.round(x * 100) / 100

// The stake, in cents, within $0 to the M6 cap. Anything that is not a number is 0.
export function clampStake(x: number): number {
  if (!Number.isFinite(x) || x <= 0) return 0
  return cents(Math.min(MAX_STAKE_USD, x))
}

// The suggestions' rule (5% of the exposure, capped at $100), then clamped under the M6 cap.
export function defaultStake(form: Pick<HedgeForm, "underlying" | "side" | "notionalUsd" | "entry">): number {
  const { underlying, side, notionalUsd, entry } = form
  if (!(notionalUsd > 0) || !(entry > 0)) return 0
  const size = notionalUsd / entry
  return clampStake(
    stakeFor({ underlying, side, size, notionalUsd, mark: entry, spotSize: 0, perpSize: side === "short" ? -size : size }),
  )
}

const yesNo = (m: TrendingMarket) => {
  const names = m.outcomes.map((o) => o.name.toLowerCase()).sort()
  return names.length === 2 && names[0] === "no" && names[1] === "yes"
}

// The markets for this underlying the template can price: binary, live, with a parsed threshold. With a mark:
// thresholds on the side where the perp loses first (above the mark for a short, below for a long), each group
// nearest the mark first. Without one: by 24h volume.
export function hedgeMarkets(markets: TrendingMarket[], underlying: string, mark?: number, side: PerpSide = "short"): HedgeMarket[] {
  const out: HedgeMarket[] = []
  for (const market of markets) {
    if (market.underlying !== underlying || !yesNo(market)) continue
    if (!market.outcomes.every((o) => o.price >= LIVE_MIN && o.price <= LIVE_MAX)) continue
    const condition = parseCondition(market.question)
    if (condition) out.push({ market, condition })
  }
  if (!(mark && mark > 0)) return out.sort((a, b) => b.market.volume24h - a.market.volume24h)
  const losing = (h: HedgeMarket) => (side === "short" ? h.condition.threshold > mark : h.condition.threshold < mark)
  const key = (h: HedgeMarket) => (losing(h) ? 0 : Infinity) + Math.abs(h.condition.threshold - mark)
  return out.sort((a, b) => key(a) - key(b) || Math.abs(a.condition.threshold - mark) - Math.abs(b.condition.threshold - mark))
}

// A short loses on a rise, so it wants the outcome that pays on a rise; a long the one that pays on a fall.
export function hedgingOutcome(side: PerpSide, condition: Condition): "Yes" | "No" {
  return (condition.direction === "above") === (side === "short") ? "Yes" : "No"
}

// When the held outcome pays: YES pays on the question's condition, NO on its opposite.
export function paysOf(condition: Condition, outcome: string): Condition {
  if (outcome.toLowerCase() === "yes") return condition
  return { direction: condition.direction === "above" ? "below" : "above", threshold: condition.threshold }
}

export const outcomePrice = (m: TrendingMarket, outcome: string) =>
  m.outcomes.find((o) => o.name.toLowerCase() === outcome.toLowerCase())?.price ?? null

// The perp leg in coins, rounded to the market's size precision. null when it rounds to zero or is not a number.
export function perpLegOf(form: HedgeForm): PerpLeg | null {
  if (!(form.notionalUsd > 0) || !(form.entry > 0)) return null
  const size = Number((form.notionalUsd / form.entry).toFixed(form.szDecimals ?? FALLBACK_SZ_DECIMALS))
  return size > 0 ? { side: form.side, size, entry: form.entry } : null
}

// Both legs as payoff inputs, or null when the form is incomplete.
export function legsOf(form: HedgeForm, hm: HedgeMarket): { perp: PerpLeg; pred: PredictionLeg } | null {
  const perp = perpLegOf(form)
  const price = outcomePrice(hm.market, form.outcome)
  const stakeUsd = clampStake(form.stakeUsd)
  if (!perp || price === null || stakeUsd <= 0) return null
  return { perp, pred: { stakeUsd, price, pays: paysOf(hm.condition, form.outcome) } }
}

export function payoffOf(form: HedgeForm, hm: HedgeMarket): Payoff | null {
  const legs = legsOf(form, hm)
  return legs && payoffCurve(legs.perp, legs.pred)
}

// The stake whose win just covers the perp's loss at the threshold: win profit = stake * (1 - p) / p.
// 0 when the perp does not lose there. Clamped under the M6 cap.
export function coverStake(form: HedgeForm, hm: HedgeMarket): number {
  const perp = perpLegOf(form)
  const price = outcomePrice(hm.market, form.outcome)
  if (!perp || price === null) return 0
  const x = hm.condition.threshold
  const loss = -(perp.side === "short" ? -1 : 1) * perp.size * (x - perp.entry)
  return loss > 0 ? clampStake(Math.ceil(((loss * price) / (1 - price)) * 100) / 100) : 0
}

// Why a leg cannot become an intent here. Midbook's testnet route opens shorts only: a buy is reduce-only
// (it shrinks a hedge's short), so a new long perp leg would not open. Not a new policy, just the route's rule.
export const LONG_NOT_EXECUTABLE =
  "A long leg is chart-only here: Midbook's testnet route only opens shorts (a buy is reduce-only, to shrink a short)."

// The HL perp leg as a normal intent: the same Draft, M6 verdict and audit path as a chat fix. A short opens
// with a sell. Returns null for a long leg (see LONG_NOT_EXECUTABLE) or an empty form.
export function perpIntent(form: HedgeForm, now: number, policyState: PolicyState = INITIAL_POLICY_STATE): Draft | null {
  const perp = perpLegOf(form)
  if (!perp || perp.side !== "short") return null
  const notionalUsd = perp.size * perp.entry
  const { decision } = evaluateOrder(policyState, DEFAULT_POLICY_CONFIG, {
    status: "ok",
    venue: "hyperliquid",
    market: form.underlying,
    notionalUsd,
    now,
  })
  return {
    id: intentId(form.underlying),
    underlying: form.underlying,
    side: "sell",
    size: perp.size,
    market: form.underlying,
    notionalUsd,
    // Not a drift fix: the template shows the combined position's drift instead. Never displayed or posted.
    driftBefore: 0,
    driftAfter: 0,
    decision,
    status: "drafted",
    createdAt: now,
  }
}

const usd0 = numberFormat({ style: "currency", currency: "USD", maximumFractionDigits: 0 })
const cent = (p: number) => `${Number((p * 100).toFixed(1))}¢`

// The Polymarket leg as a preview intent (never executable). null when the form is incomplete.
export function polymarketIntent(form: HedgeForm, hm: HedgeMarket): PolymarketPreviewIntent | null {
  const legs = legsOf(form, hm)
  if (!legs) return null
  const { stakeUsd, price, pays } = legs.pred
  const shares = cents(stakeUsd / price)
  const name = form.outcome.toUpperCase()
  return {
    venue: "polymarket",
    mode: "preview",
    executable: false,
    marketId: hm.market.id,
    marketUrl: hm.market.url,
    question: hm.market.question,
    outcome: form.outcome,
    price,
    stakeUsd,
    shares,
    payoutUsd: shares,
    pays,
    why:
      `${formatUsd(stakeUsd)} on ${name} at ${cent(price)} buys about ${formatSize(shares)} shares that pay ${formatUsd(shares)} ` +
      `if ${form.underlying} ends ${pays.direction} ${usd0(pays.threshold)} under the market's own rules. This leg is manual on Polymarket for now; Midbook does not trade there yet.`,
  }
}

export const signedUsd = (x: number) => `${x >= 0 ? "+" : "−"}${formatUsd(Math.abs(x))}`

// The plain-words reading of the combined position, a few short sentences.
export function explainHedge(form: HedgeForm, hm: HedgeMarket, payoff: Payoff): string[] {
  const perp = perpLegOf(form)!
  const { summary: s } = payoff
  const u = form.underlying
  const name = form.outcome.toUpperCase()
  const pays = paysOf(hm.condition, form.outcome)
  const x = usd0(pays.threshold)
  const stake = clampStake(form.stakeUsd)
  const lines = [
    `You'd be ${form.side} ${formatSize(perp.size)} ${u} perp from ${formatUsd(perp.entry)} (about ${formatUsd(perp.size * perp.entry)}), ` +
      `plus ${formatUsd(stake)} on ${name}, which pays ${formatUsd(s.shares)} if ${u} ends ${pays.direction} ${x}.`,
    `${pays.direction === "above" ? "Just above" : "Just below"} ${x} the combined P&L is ${signedUsd(s.atThreshold.paid)}; ` +
      `on the other side the ${name} stake is lost and it is ${signedUsd(s.atThreshold.notPaid)}.`,
  ]
  const against = (pays.direction === "above") === (form.side === "short")
  if (!against) {
    lines.push(`This ${name} leg pays on the move your ${form.side} already profits from, so it adds to the bet instead of hedging it.`)
  } else if (s.drift === null) {
    lines.push(`The threshold sits where the perp is still in profit, so the ${name} leg pays before the perp starts losing.`)
  } else if (Math.abs(s.drift) < 5) {
    lines.push(`At the threshold the ${name} win covers the perp's loss almost exactly.`)
  } else if (s.drift > 0) {
    lines.push(`At the threshold the ${name} win covers ${Math.round(100 - s.drift)}% of the perp's loss: under-hedged.`)
  } else {
    lines.push(`At the threshold the ${name} win is ${Math.round(-s.drift)}% more than the perp's loss: over-hedged, a net bet on the move.`)
  }
  lines.push(
    s.lossUnbounded
      ? `The prediction leg pays a fixed amount, so far past ${x} the short's loss grows again with no floor.`
      : `The prediction leg pays a fixed amount, so far past ${x} the long's loss grows again, down to ${u} at zero.`,
  )
  return lines
}

// Chart axis ticks: about `count` round steps (1, 2, 2.5 or 5 × 10^k apart) from at or below lo to at or above hi.
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo]
  const raw = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag
  const from = Math.floor(lo / step + 1e-9)
  const to = Math.ceil(hi / step - 1e-9)
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toFixed(10)))
}
