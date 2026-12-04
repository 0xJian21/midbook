import { isDriftAlert, isLiqAlert, type HedgeGroup } from "./hedge"

export type StrategyStatus = "healthy" | "drifting" | "breached" | "unknown"

// Built on the hedge.ts thresholds. Breached = liquidation-distance alert, Drifting = drift alert (and not
// breached), Healthy = neither. Unknown when neither input can be computed (e.g. a lone spot balance).
// A hedge whose liq price is unknown (cross margin) is still judged on drift.
export function strategyStatus(g: HedgeGroup): StrategyStatus {
  if (isLiqAlert(g.liqDistance)) return "breached"
  if (isDriftAlert(g.drift)) return "drifting"
  if (g.drift === null && g.liqDistance === null) return "unknown"
  return "healthy"
}

export function legsText(g: HedgeGroup): string {
  const legs: string[] = []
  if (g.spot) legs.push(Number(g.spot.total) < 0 ? "borrowed spot" : "long spot")
  if (g.perp) legs.push(`${Number(g.perp.szi) < 0 ? "short" : "long"} perp`)
  return legs.join(" + ")
}
