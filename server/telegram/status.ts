// Plain-text group summary for /status. Every number goes through the shared formatters, so
// Telegram shows the same strings as the console. A missing value is a dash, never a guess.
import { DATA_SOURCE_LABEL } from "../../src/lib/demo.ts"
import { dash, pct, signedUsd } from "../../src/lib/format.ts"
import {
  DRIFT_ALERT_PCT,
  LIQ_DISTANCE_ALERT_PCT,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  type HedgeGroup,
} from "../../src/lib/hedge.ts"

const orDash = (v: number | null, f: (v: number) => string) => (v === null ? dash : f(v))

export const flagsOf = (g: HedgeGroup): string[] => [
  ...(isDriftAlert(g.drift) ? [`Drifted (over ${DRIFT_ALERT_PCT}%)`] : []),
  ...(isLiqAlert(g.liqDistance) ? [`Near liquidation (under ${LIQ_DISTANCE_ALERT_PCT}%)`] : []),
]

function formatGroup(g: HedgeGroup): string {
  const flags = flagsOf(g)
  const liq = orDash(g.liqDistance, (d) => pct(d)) + (isLiqDistanceAbsurd(g.liqDistance) ? " (likely account-wide)" : "")
  return [
    `${g.underlying}: ${g.hedged ? "hedged" : "not a hedged pair"}`,
    `  Drift: ${orDash(g.drift, (d) => pct(d))}`,
    `  Funding: ${orDash(g.fundingHourlyPct, (f) => pct(f, 5))} / h, ${orDash(g.fundingAnnualPct, (f) => pct(f))} / year`,
    `  Funding received: ${orDash(g.fundingReceivedUsd, signedUsd)}`,
    `  Liq. distance: ${liq}`,
    `  Flags: ${flags.length ? flags.join(", ") : "none"}`,
  ].join("\n")
}

export function formatStatus(address: string, groups: HedgeGroup[]): string {
  const head = `Midbook status for ${address}\nData: ${DATA_SOURCE_LABEL.live}`
  if (groups.length === 0) return `${head}\n\nNo hedge groups found: no spot balance or perp position.`
  return `${head}\n\n${groups.map(formatGroup).join("\n\n")}`
}
