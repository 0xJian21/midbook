// Pure payoff of a Hyperliquid perp leg plus a binary prediction-market leg, at expiry, over a range of
// terminal prices. For the strategy chart: points to plot and a few summary numbers. No I/O, no clock.
// The prediction leg is preview only (Polymarket is never executed); the model treats it as settling on the terminal
// price, so a "reach"/"dip to" touch market is approximated by where the price ends.
import type { Condition } from "./suggest.ts"

export type PerpLeg = { side: "long" | "short"; size: number; entry: number }
// `pays` is when the held outcome wins (YES on "ETH above $X" pays above X; NO on it pays below X).
export type PredictionLeg = { stakeUsd: number; price: number; pays: Condition }

export type PayoffPoint = { price: number; perp: number; prediction: number; combined: number }

export type PayoffSummary = {
  shares: number
  // Profit of the prediction leg when it wins (shares - stake). It loses the stake otherwise.
  winProfitUsd: number
  maxLossInRange: number
  maxGainInRange: number
  // A short perp keeps losing as price rises, so its loss has no floor beyond the range.
  lossUnbounded: boolean
  // Terminal prices where the combined P&L crosses zero, ascending. Includes the threshold when the jump there crosses zero.
  breakevens: number[]
  // Combined P&L on each side of the threshold: with the prediction leg lost and won.
  atThreshold: { threshold: number; notPaid: number; paid: number }
  // As in hedge.ts: the share (%) of the perp's loss at the threshold that the prediction win does not cover.
  // 0 = covered, positive = under-hedged, negative = over-hedged. null when the perp does not lose at the threshold.
  drift: number | null
}

export type Payoff = { points: PayoffPoint[]; summary: PayoffSummary }

const sign = (side: PerpLeg["side"]) => (side === "long" ? 1 : -1)
export const perpPnl = (leg: PerpLeg, s: number) => sign(leg.side) * leg.size * (s - leg.entry)

// Strict: at exactly the threshold neither "above" nor "below" pays.
const wins = (pays: Condition, s: number) => (pays.direction === "above" ? s > pays.threshold : s < pays.threshold)
export const predictionPnl = (leg: PredictionLeg, s: number) => (wins(leg.pays, s) ? leg.stakeUsd / leg.price - leg.stakeUsd : -leg.stakeUsd)

const round = (x: number) => Math.round(x * 1e6) / 1e6

// Default range: the entry ±30%, widened so the threshold sits well inside. `steps` intervals.
export function payoffCurve(perp: PerpLeg, pred: PredictionLeg, { from, to, steps = 60 }: { from?: number; to?: number; steps?: number } = {}): Payoff | null {
  const x = pred.pays.threshold
  const valid = [perp.size, perp.entry, pred.stakeUsd, x].every((v) => Number.isFinite(v) && v > 0) && pred.price > 0 && pred.price < 1
  if (!valid || !Number.isInteger(steps) || steps < 2) return null
  const span = Math.max(0.3, (1.2 * Math.abs(x - perp.entry)) / perp.entry)
  const lo = from ?? Math.max(0, perp.entry * (1 - span))
  const hi = to ?? perp.entry * (1 + span)
  if (!(hi > lo) || lo < 0) return null

  const shares = pred.stakeUsd / pred.price
  const winProfitUsd = shares - pred.stakeUsd
  const lose = -pred.stakeUsd
  const point = (s: number, prediction = predictionPnl(pred, s)): PayoffPoint => {
    const p = perpPnl(perp, s)
    return { price: round(s), perp: round(p), prediction: round(prediction), combined: round(p + prediction) }
  }
  // Left and right limits at the threshold, so a chart draws the jump as a vertical step.
  const below = pred.pays.direction === "below"
  const left = point(x, below ? winProfitUsd : lose)
  const right = point(x, below ? lose : winProfitUsd)

  const grid = Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps).filter((s) => Math.abs(s - x) > 1e-9)
  const inRange = x >= lo && x <= hi
  const points = [...grid.map((s) => point(s)), ...(inRange ? [left, right] : [])].sort((a, b) => a.price - b.price)

  // Each side of the threshold is linear: perp(S) + c = 0 at S = entry - c / (sign * size).
  const zero = (c: number) => perp.entry - c / (sign(perp.side) * perp.size)
  const paidRoot = zero(winProfitUsd)
  const lostRoot = zero(lose)
  const roots = [
    ...(wins(pred.pays, paidRoot) ? [paidRoot] : []),
    ...(!wins(pred.pays, lostRoot) ? [lostRoot] : []),
    ...(Math.sign(left.combined) * Math.sign(right.combined) < 0 ? [x] : []),
  ]
  const breakevens = [...new Set(roots.filter((r) => r >= 0).map(round))].sort((a, b) => a - b)

  const combined = points.map((p) => p.combined)
  const perpAtX = perpPnl(perp, x)
  return {
    points,
    summary: {
      shares: round(shares),
      winProfitUsd: round(winProfitUsd),
      maxLossInRange: Math.min(...combined),
      maxGainInRange: Math.max(...combined),
      lossUnbounded: perp.side === "short",
      breakevens,
      atThreshold: { threshold: x, notPaid: below ? right.combined : left.combined, paid: below ? left.combined : right.combined },
      drift: perpAtX < 0 ? round((1 - winProfitUsd / -perpAtX) * 100) : null,
    },
  }
}

// The price ranges where the combined P&L is above zero, from the plotted points (edges at the zero crossings).
export function profitZones(points: PayoffPoint[]): [number, number][] {
  const zones: [number, number][] = []
  let start: number | null = null
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const prev = points[i - 1]
    const cross = (a: PayoffPoint, b: PayoffPoint) => (a.price === b.price ? a.price : a.price + ((b.price - a.price) * (0 - a.combined)) / (b.combined - a.combined))
    if (p.combined > 0 && start === null) start = prev && prev.combined <= 0 ? cross(prev, p) : p.price
    if (p.combined <= 0 && start !== null) {
      zones.push([start, cross(prev, p)])
      start = null
    }
  }
  if (start !== null) zones.push([start, points.at(-1)!.price])
  return zones.filter(([a, b]) => b > a)
}
