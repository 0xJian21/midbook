// Edge-triggered alerts. A standing breach alerts once and re-arms after it clears, so a poll
// every minute never spams. State is owned by the caller and keyed by address + underlying + kind.
import { pct } from "../../src/lib/format.ts"
import {
  DRIFT_ALERT_PCT,
  LIQ_DISTANCE_ALERT_PCT,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  type HedgeGroup,
} from "../../src/lib/hedge.ts"

export type AlertKind = "drift" | "liquidation" | "funding"

export type Alert = { kind: AlertKind; underlying: string; text: string; group: HedgeGroup }

export type AlertState = {
  // Keys of breaches that already alerted and have not cleared.
  active: ReadonlySet<string>
  // Last non-zero sign of hourly funding per hedged group.
  fundingSign: ReadonlyMap<string, 1 | -1>
}

export const INITIAL_ALERT_STATE: AlertState = { active: new Set(), fundingSign: new Map() }

const keyOf = (address: string, underlying: string, kind: AlertKind) => `${address.toLowerCase()}|${underlying}|${kind}`

const word = (sign: 1 | -1) => (sign > 0 ? "positive" : "negative")

export function evaluateAlerts(
  address: string,
  groups: HedgeGroup[],
  prev: AlertState,
): { alerts: Alert[]; next: AlertState } {
  const alerts: Alert[] = []
  const active = new Set<string>()
  const fundingSign = new Map<string, 1 | -1>()

  // Alerts the first time a breach is seen and stays quiet while it stands.
  const breach = (g: HedgeGroup, kind: AlertKind, text: string) => {
    const key = keyOf(address, g.underlying, kind)
    active.add(key)
    if (!prev.active.has(key)) alerts.push({ kind, underlying: g.underlying, text, group: g })
  }

  for (const g of groups) {
    if (g.hedged && g.drift !== null && isDriftAlert(g.drift)) {
      breach(g, "drift", `${g.underlying} hedge drift is ${pct(g.drift)}, over the ${DRIFT_ALERT_PCT}% alert threshold.`)
    }
    if (g.liqDistance !== null && isLiqAlert(g.liqDistance) && !isLiqDistanceAbsurd(g.liqDistance)) {
      breach(
        g,
        "liquidation",
        `${g.underlying} liquidation distance is ${pct(g.liqDistance)}, under the ${LIQ_DISTANCE_ALERT_PCT}% alert threshold.`,
      )
    }
    if (g.hedged && g.fundingHourlyPct !== null && g.fundingAnnualPct !== null) {
      const key = keyOf(address, g.underlying, "funding")
      const was = prev.fundingSign.get(key)
      // Zero is not a sign: it neither alerts nor changes the remembered sign.
      const now = g.fundingHourlyPct > 0 ? 1 : g.fundingHourlyPct < 0 ? -1 : was
      if (now !== undefined) fundingSign.set(key, now)
      if (was !== undefined && now !== undefined && now !== was) {
        alerts.push({
          kind: "funding",
          underlying: g.underlying,
          text: `${g.underlying} funding flipped from ${word(was)} to ${word(now)}: now ${pct(g.fundingHourlyPct, 5)} / h (${pct(g.fundingAnnualPct)} / year).`,
          group: g,
        })
      }
    }
  }

  // State for other addresses passes through untouched; this address's state is rebuilt from this poll.
  const mine = `${address.toLowerCase()}|`
  for (const k of prev.active) if (!k.startsWith(mine)) active.add(k)
  for (const [k, v] of prev.fundingSign) if (!k.startsWith(mine)) fundingSign.set(k, v)

  return { alerts, next: { active, fundingSign } }
}
