import type { Market } from "@/lib/hedge"
import type { Item } from "@/lib/portfolioModel"
import type { PredictionPosition } from "@/lib/predictions"

// Portfolio v4 overview: what the money is in, by category and by platform, plus the 24h movers. Values are gross
// (a short perp counts by its size), the same as the total.
export type Category = "holdings" | "perps" | "predictions"
export const CATEGORY_LABEL: Record<Category, string> = { holdings: "Holdings", perps: "Perps", predictions: "Predictions" }
export const CATEGORY_COLOR: Record<Category, string> = { holdings: "var(--color-long)", perps: "var(--color-short)", predictions: "var(--color-info)" }

export type Slice<K extends string> = { key: K; label: string; usd: number; pct: number }

const slices = <K extends string>(parts: { key: K; label: string; usd: number }[]): Slice<K>[] => {
  const total = parts.reduce((s, p) => s + p.usd, 0)
  return parts.filter((p) => p.usd > 0).map((p) => ({ ...p, pct: total > 0 ? (p.usd / total) * 100 : 0 })).sort((a, b) => b.usd - a.usd)
}

const sum = (xs: { valueUsd: number | null }[]) => xs.reduce((s, x) => s + (x.valueUsd ?? 0), 0)

export function byCategory(items: Item[], predictions: PredictionPosition[]): Slice<Category>[] {
  return slices<Category>([
    { key: "holdings", label: CATEGORY_LABEL.holdings, usd: sum(items.filter((i) => i.platform === "spot")) },
    { key: "perps", label: CATEGORY_LABEL.perps, usd: sum(items.filter((i) => i.platform === "perps")) },
    { key: "predictions", label: CATEGORY_LABEL.predictions, usd: sum(predictions) },
  ])
}

export function byPlatformName(items: Item[], predictions: PredictionPosition[]): Slice<string>[] {
  const venues = [...new Set(items.map((i) => i.venue))]
  return slices<string>([
    ...venues.map((v) => ({ key: v, label: v, usd: sum(items.filter((i) => i.venue === v)) })),
    { key: "Polymarket", label: "Polymarket", usd: sum(predictions) },
  ])
}

export type Mover = { coin: string; changePct: number; pnlUsd: number; valueUsd: number }

// Per coin: the 24h price change and what it did to these positions (a short gains when the price falls).
export function movers(items: Item[], markets: Record<string, Market>): Mover[] {
  const byCoin = new Map<string, Mover>()
  for (const i of items) {
    const m = markets[i.coin]
    if (!m?.prevDayPx || !(m.markPx > 0) || i.valueUsd === null) continue
    const changePct = (m.markPx / m.prevDayPx - 1) * 100
    // Value now / (1 + change) is the value a day ago; the difference is the day's P&L for a long.
    const pnl = (i.valueUsd - i.valueUsd / (1 + changePct / 100)) * (i.side === "short" ? -1 : 1)
    const cur = byCoin.get(i.coin) ?? { coin: i.coin, changePct, pnlUsd: 0, valueUsd: 0 }
    byCoin.set(i.coin, { ...cur, pnlUsd: cur.pnlUsd + pnl, valueUsd: cur.valueUsd + i.valueUsd })
  }
  return [...byCoin.values()].sort((a, b) => Math.abs(b.pnlUsd) - Math.abs(a.pnlUsd))
}
