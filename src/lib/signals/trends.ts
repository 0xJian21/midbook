// The "Checked Polymarket trends" step, as plain data: which underlyings to ask about, the one-line result
// and the detail lines. Pure: no I/O. Market questions are untrusted text, only quoted.
import type { ToolStep } from "../chatStore.ts"
import type { HedgeGroup } from "../hedge.ts"
import { headlineOdds } from "./polymarket.ts"
import { probability, type Suggestion } from "./suggest.ts"
import { isSignalUnderlying, SIGNAL_UNDERLYINGS, type SignalUnderlying, type TrendingMarket } from "./types.ts"
import { numberFormat } from "../numberFormat.ts"

export const TRENDS_TITLE = "Checked Polymarket trends"
const MAX_DETAIL = 8

// The portfolio's underlyings Polymarket trends can match, in the fixed ETH, BTC, SOL, HYPE order.
export function trendUnderlyings(groups: HedgeGroup[]): SignalUnderlying[] {
  const held = new Set(groups.map((g) => g.underlying).filter(isSignalUnderlying))
  return SIGNAL_UNDERLYINGS.filter((u) => held.has(u))
}

const compactUsd = numberFormat({ style: "currency", currency: "USD", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 })
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)

export function marketLine(m: TrendingMarket): string {
  const odds = headlineOdds(m)
  return `${m.underlying} · ${m.question} · ${odds.outcome} ${probability(odds.price)} · ${compactUsd(m.volume24h)} 24h volume`
}

const SOURCE_LINE = "Public Gamma API through this server: read-only, no key, no orders."

// The step when there is nothing to ask Polymarket about (no fetch is made).
export function noUnderlyingsStep(): ToolStep {
  return {
    id: "polymarket",
    title: TRENDS_TITLE,
    result: "No ETH, BTC, SOL or HYPE positions to match",
    detail: ["Polymarket trends are matched to ETH, BTC, SOL and HYPE positions only."],
    status: "ok",
  }
}

export function trendsStep(markets: TrendingMarket[], asked: SignalUnderlying[]): ToolStep {
  const found = asked.filter((u) => markets.some((m) => m.underlying === u))
  const lines = markets.map(marketLine)
  const detail = lines.length <= MAX_DETAIL ? lines : [...lines.slice(0, MAX_DETAIL - 1), `…and ${lines.length - MAX_DETAIL + 1} more`]
  return {
    id: "polymarket",
    title: TRENDS_TITLE,
    result: markets.length === 0 ? "No matching markets" : `${markets.length} ${markets.length === 1 ? "market" : "markets"} for ${list(found)}`,
    detail: [...(markets.length === 0 ? [`No open markets for ${list(asked)} right now.`] : detail), SOURCE_LINE],
    status: "ok",
  }
}

export function failedStep(error: string): ToolStep {
  return { id: "polymarket", title: TRENDS_TITLE, result: "Failed", detail: [error, SOURCE_LINE], status: "error" }
}

// What the chat shows from the ranked suggestions: at most `hedges` hedge legs (no more than `perUnderlying`
// for one underlying, so one busy tape does not crowd out the rest) and at most `related` related markets.
export function pickSuggestions(ranked: Suggestion[], { hedges = 3, perUnderlying = 2, related = 3 } = {}): Suggestion[] {
  const per = new Map<string, number>()
  const legs: Suggestion[] = []
  for (const s of ranked) {
    if (s.kind !== "hedge" || legs.length >= hedges) continue
    const n = per.get(s.underlying) ?? 0
    if (n >= perUnderlying) continue
    per.set(s.underlying, n + 1)
    legs.push(s)
  }
  return [...legs, ...ranked.filter((s) => s.kind === "related").slice(0, related)]
}
