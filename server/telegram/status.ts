// Plain-text group summary for /status. Every number goes through the shared formatters, so
// Telegram shows the same strings as the console. A missing value is a dash, never a guess.
import { DATA_SOURCE_LABEL } from "../../src/lib/demo.ts"
import { dash, pct, shortAddress, signedUsd } from "../../src/lib/format.ts"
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

// `ensName` is the verified ENS name for the address, when there is one; the address is then shown short beside it.
export const whoOf = (address: string, ensName: string | null) => (ensName ? `${ensName} (${shortAddress(address)})` : address)

export function formatStatus(address: string, groups: HedgeGroup[], ensName: string | null = null): string {
  const head = `Midbook status for ${whoOf(address, ensName)}\nData: ${DATA_SOURCE_LABEL.live}`
  if (groups.length === 0) return `${head}\n\nNo hedge groups found: no spot balance or perp position.`
  return `${head}\n\n${groups.map(formatGroup).join("\n\n")}`
}

// Telegram rejects messages over 4096 characters. Packs whole lines into chunks of at most `max`;
// a line longer than `max` is hard-split. Nothing is dropped except blank edges between chunks.
export function chunkText(text: string, max = 4096): string[] {
  const chunks: string[] = []
  let cur = ""
  const flush = () => {
    const out = cur.replace(/\n+$/, "")
    if (out) chunks.push(out)
    cur = ""
  }
  for (const line of text.split("\n")) {
    for (let i = 0; i === 0 || i < line.length; i += max) {
      const piece = line.slice(i, i + max)
      if (cur === "") {
        cur = piece
      } else if (cur.length + 1 + piece.length <= max) {
        cur += "\n" + piece
      } else {
        flush()
        cur = piece
      }
    }
  }
  flush()
  return chunks
}
