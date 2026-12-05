// Pure Polymarket suggestions (Track 4): the user's Hyperliquid exposure plus trending markets in, ranked
// suggestions out. Nothing here fetches, signs or orders. Every intent is a preview: Polymarket has no testnet,
// so Midbook never executes there. Market questions are untrusted text and are only quoted, never followed.
import { size as formatSize } from "../format.ts"
import { formatUsd, type HedgeGroup } from "../hedge.ts"
import type { TrendingMarket } from "./types.ts"

// The suggested stake is a small share of the exposure, capped far under the M6 $500 per-order cap.
export const STAKE_SHARE = 0.05
export const MAX_STAKE_USD = 100
// Below this net notional there is nothing worth hedging.
export const MIN_EXPOSURE_USD = 10
// A binary market priced outside this band is all but decided, so it is no use as a hedge.
const LIVE_MIN = 0.02
const LIVE_MAX = 0.98
// A hedge leg priced above this pays too little to protect anything ($100 at 98¢ wins about $2), so the market
// is shown as related instead of as a hedge.
export const HEDGE_MAX_PRICE = 0.6

export type Exposure = {
  underlying: string
  side: "long" | "short"
  // Net coin units (positive) and their notional at the mark.
  size: number
  notionalUsd: number
  mark: number
  // The legs behind the net: spot balance (0 when none) and signed perp size (negative = short).
  spotSize: number
  perpSize: number
}

// "ETH above $4,000": the price condition a market (or a chosen outcome) pays on.
export type Condition = { direction: "above" | "below"; threshold: number }

export type PolymarketPreviewIntent = {
  venue: "polymarket"
  mode: "preview"
  executable: false
  marketId: string
  marketUrl: string
  question: string
  outcome: string
  // The outcome's price, 0..1 (its implied probability).
  price: number
  stakeUsd: number
  // Each share pays $1 if the outcome wins, so payoutUsd = shares.
  shares: number
  payoutUsd: number
  // When the chosen outcome pays, as a price condition on the underlying.
  pays: Condition
  why: string
}

export type Suggestion = {
  id: string
  // "hedge": the question has a price threshold and direction. "related": same underlying, no direction found.
  kind: "hedge" | "related"
  underlying: string
  exposure: Exposure
  market: TrendingMarket
  condition: Condition | null
  text: string
  score: number
  // null for "related": with no direction there is no leg to preview.
  intent: PolymarketPreviewIntent | null
}

export function exposureOf(g: HedgeGroup): Exposure | null {
  if (g.mark === null || !(g.mark > 0)) return null
  // A negative balance is a borrow, not a long leg (as in hedge.ts).
  const spot = g.spot ? Math.max(0, Number(g.spot.total)) : 0
  const perp = g.perp ? Number(g.perp.szi) : 0
  if (!Number.isFinite(spot) || !Number.isFinite(perp)) return null
  const net = spot + perp
  const notionalUsd = Math.abs(net) * g.mark
  if (notionalUsd < MIN_EXPOSURE_USD) return null
  return { underlying: g.underlying, side: net > 0 ? "long" : "short", size: Math.abs(net), notionalUsd, mark: g.mark, spotSize: spot, perpSize: perp }
}

const UP = /\b(?:above|over|reach(?:es)?|hit|exceed|greater than|higher than|rise to|climb to)\b/gi
const DOWN = /\b(?:below|under|dip(?:s)? to|fall(?:s)? to|drop(?:s)? to|less than|lower than)\b/gi
const PRICE = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*([kKmM]\b)?/

// The threshold and direction of a price question ("above $4,000", "dip to $1,250", "reach $90k"). The direction
// is the last direction word before the price. null when there is no price, no direction, or a range.
export function parseCondition(question: string): Condition | null {
  const m = PRICE.exec(question)
  if (!m || /\bbetween\b/i.test(question)) return null
  const unit = m[3]?.toLowerCase() === "k" ? 1e3 : m[3]?.toLowerCase() === "m" ? 1e6 : 1
  const threshold = Number(m[1].replace(/,/g, "") + (m[2] ?? "")) * unit
  if (!Number.isFinite(threshold) || threshold <= 0) return null
  const before = question.slice(0, m.index)
  const last = (re: RegExp) => Math.max(-1, ...[...before.matchAll(re)].map((x) => x.index))
  const up = last(UP)
  const down = last(DOWN)
  if (up === down) return null
  return { direction: up > down ? "above" : "below", threshold }
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const probability = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`
const cents = (p: number) => `${Number((p * 100).toFixed(1))}¢`
const round2 = (x: number) => Math.round(x * 100) / 100

function exposureText(e: Exposure): string {
  const u = e.underlying
  if (e.spotSize === 0) return `${e.side} ${formatSize(e.size)} ${u} perps`
  if (e.perpSize === 0) return `long ${formatSize(e.size)} ${u} spot`
  const perp = `${formatSize(Math.abs(e.perpSize))} perp ${e.perpSize < 0 ? "short" : "long"}`
  return `net ${e.side} ${formatSize(e.size)} ${u} (${formatSize(e.spotSize)} spot, ${perp})`
}

// "rallies past $4,000" or "stays above $1,250", depending on where the threshold sits against the mark.
function moveText(pays: Condition, mark: number): string {
  const x = usd.format(pays.threshold)
  if (pays.direction === "above") return pays.threshold > mark ? `rallies past ${x}` : `stays above ${x}`
  return pays.threshold < mark ? `falls below ${x}` : `stays below ${x}`
}

const binary = (m: TrendingMarket) => {
  const names = m.outcomes.map((o) => o.name.toLowerCase())
  return m.outcomes.length === 2 && names.includes("yes") && names.includes("no")
}
const live = (m: TrendingMarket) => !binary(m) || m.outcomes.every((o) => o.price >= LIVE_MIN && o.price <= LIVE_MAX)

export function stakeFor(e: Exposure): number {
  return Math.min(MAX_STAKE_USD, Math.max(1, Math.round(e.notionalUsd * STAKE_SHARE)))
}

function hedge(e: Exposure, m: TrendingMarket, condition: Condition): Suggestion {
  // A short loses when price rises, so it wants the outcome that pays on a rise; a long wants the one that pays on a fall.
  const wantRise = e.side === "short"
  const yes = (condition.direction === "above") === wantRise
  const outcome = m.outcomes.find((o) => o.name.toLowerCase() === (yes ? "yes" : "no"))!
  const pays: Condition = yes ? condition : { direction: condition.direction === "above" ? "below" : "above", threshold: condition.threshold }
  const stakeUsd = stakeFor(e)
  const shares = round2(stakeUsd / outcome.price)
  const name = outcome.name.toUpperCase()
  const u = e.underlying
  const text = `You're ${exposureText(e)}; '${m.question}' is at ${probability(outcome.price)} ${name}. A ${name} leg would pay if ${u} ${moveText(pays, e.mark)}, against your ${e.side}.`
  const why =
    `Preview only: ${usd.format(stakeUsd)} on ${name} at ${cents(outcome.price)} buys ${formatSize(shares)} shares that pay ${formatUsd(shares)} ` +
    `if ${u} ends up ${pays.direction} ${usd.format(pays.threshold)} under the market's own rules. ` +
    `Sized at ${STAKE_SHARE * 100}% of your ${formatUsd(e.notionalUsd)} ${u} exposure, capped at ${usd.format(MAX_STAKE_USD)}. Midbook does not place Polymarket orders.`
  const distancePct = (Math.abs(condition.threshold - e.mark) / e.mark) * 100
  return {
    id: `${u}-${m.id}`,
    kind: "hedge",
    underlying: u,
    exposure: e,
    market: m,
    condition,
    text,
    score: 100 - Math.min(distancePct, 50),
    intent: {
      venue: "polymarket",
      mode: "preview",
      executable: false,
      marketId: m.id,
      marketUrl: m.url,
      question: m.question,
      outcome: outcome.name,
      price: outcome.price,
      stakeUsd,
      shares,
      payoutUsd: shares,
      pays,
      why,
    },
  }
}

function related(e: Exposure, m: TrendingMarket): Suggestion {
  const top = [...m.outcomes].sort((a, b) => b.price - a.price)[0]
  const odds = top ? ` (${top.name} at ${probability(top.price)})` : ""
  return {
    id: `${e.underlying}-${m.id}`,
    kind: "related",
    underlying: e.underlying,
    exposure: e,
    market: m,
    condition: null,
    text: `You're ${exposureText(e)}; related market: '${m.question}'${odds}. It has no clear price direction, so no hedge leg is suggested.`,
    score: 10 + Math.log10(1 + m.volume24h),
    intent: null,
  }
}

// Ranked suggestions: direction-matched hedges first (threshold closest to the mark first), then related markets
// by 24h volume. At most `limit`.
export function suggestHedges(groups: HedgeGroup[], markets: TrendingMarket[], { limit = 5 }: { limit?: number } = {}): Suggestion[] {
  const out: Suggestion[] = []
  for (const g of groups) {
    const e = exposureOf(g)
    if (!e) continue
    for (const m of markets) {
      if (m.underlying !== e.underlying || !live(m)) continue
      const condition = binary(m) ? parseCondition(m.question) : null
      const h = condition ? hedge(e, m, condition) : null
      out.push(h && h.intent && h.intent.price <= HEDGE_MAX_PRICE ? h : related(e, m))
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit)
}
