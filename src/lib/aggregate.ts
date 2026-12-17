import type { Market } from "./hedge"
import type { PerpPosition, Portfolio, SpotBalance } from "./hyperliquid"

export type AggregatedPortfolio = {
  // null = not every selected address has a real number for it. Never a partial sum.
  accountValue: string | null
  totalMarginUsed: string | null
  withdrawable: string | null
  // Worst portfolio margin ratio, only when every contributing wallet is on portfolio margin; else null.
  portfolioMarginRatio: number | null
  positions: PerpPosition[]
  balances: SpotBalance[]
  markets: Record<string, Market>
  fetchedAt: number | null
  // Selected addresses that fed the rows above, and those that did not (not loaded, failed, or unreadable).
  contributing: string[]
  missing: string[]
  // True only when something is selected and nothing is missing. Totals are non-null only then.
  complete: boolean
}

const DECIMAL = /^-?\d+(\.\d+)?$/

// Exact decimal sum on strings (no float drift). null if any input is not a plain decimal.
function sumDecimals(values: unknown[]): string | null {
  if (values.length === 0) return null
  const parsed: { neg: boolean; int: string; frac: string }[] = []
  for (const v of values) {
    if (typeof v !== "string" || !DECIMAL.test(v)) return null
    const [int, frac = ""] = v.replace("-", "").split(".")
    parsed.push({ neg: v.startsWith("-"), int, frac })
  }
  const scale = Math.max(...parsed.map((p) => p.frac.length))
  let total = 0n
  for (const p of parsed) {
    const n = BigInt(p.int + p.frac.padEnd(scale, "0"))
    total += p.neg ? -n : n
  }
  const neg = total < 0n
  const digits = (neg ? -total : total).toString().padStart(scale + 1, "0")
  const int = digits.slice(0, digits.length - scale)
  const frac = digits.slice(digits.length - scale).replace(/0+$/, "")
  return `${neg ? "-" : ""}${int}${frac ? `.${frac}` : ""}`
}

const isDecimal = (v: unknown) => typeof v === "string" && DECIMAL.test(v)

// Row fields we sum must be readable, otherwise the portfolio cannot honestly contribute rows.
const rowsReadable = (p: Portfolio) =>
  p.positions.every((x) => isDecimal(x.szi) && isDecimal(x.positionValue) && isDecimal(x.unrealizedPnl)) &&
  p.balances.every((b) => isDecimal(b.total) && isDecimal(b.hold))

function group<T extends { coin: string }>(rows: T[]): T[][] {
  const by = new Map<string, T[]>()
  for (const r of rows) by.set(r.coin, [...(by.get(r.coin) ?? []), r])
  return [...by.values()]
}

function mergePositions(legs: PerpPosition[]): PerpPosition {
  if (legs.length === 1) return legs[0]
  const [first] = legs
  const weights = legs.map((l) => Math.abs(Number(l.szi)))
  const totalWeight = weights.reduce((a, b) => a + b, 0)
  const entries = legs.map((l) => l.entryPx)
  const sameSide = legs.every((l) => Number(l.szi) > 0) || legs.every((l) => Number(l.szi) < 0)
  const entryPx =
    sameSide && entries.every((e) => e !== null && isDecimal(e)) && totalWeight > 0
      ? String(entries.reduce((s, e, i) => s + Number(e) * weights[i], 0) / totalWeight)
      : null
  const sameLev = legs.every(
    (l) => l.leverage !== null && first.leverage !== null && l.leverage.type === first.leverage.type && l.leverage.value === first.leverage.value,
  )
  const funding = sumDecimals(legs.map((l) => l.cumFunding?.sinceOpen))
  return {
    coin: first.coin,
    szi: sumDecimals(legs.map((l) => l.szi))!,
    entryPx,
    positionValue: sumDecimals(legs.map((l) => l.positionValue))!,
    unrealizedPnl: sumDecimals(legs.map((l) => l.unrealizedPnl))!,
    leverage: sameLev ? first.leverage : null,
    // Each leg liquidates on its own account's margin; a combined price would be invented.
    liquidationPx: null,
    ...(funding === null ? {} : { cumFunding: { sinceOpen: funding } }),
  }
}

export function aggregatePortfolios(
  selected: Array<{ address: string; portfolio: Portfolio | null }>,
): AggregatedPortfolio {
  const contributing: { address: string; portfolio: Portfolio }[] = []
  const missing: string[] = []
  for (const s of selected) {
    if (s.portfolio !== null && rowsReadable(s.portfolio)) contributing.push({ address: s.address, portfolio: s.portfolio })
    else missing.push(s.address)
  }
  const ps = contributing.map((c) => c.portfolio)
  const complete = selected.length > 0 && missing.length === 0
  const total = (pick: (p: Portfolio) => unknown) => (complete ? sumDecimals(ps.map(pick)) : null)

  return {
    accountValue: total((p) => p.accountValue),
    totalMarginUsed: total((p) => p.totalMarginUsed),
    withdrawable: total((p) => p.withdrawable),
    portfolioMarginRatio: complete && ps.every((p) => p.portfolioMarginRatio !== null && p.portfolioMarginRatio !== undefined) ? Math.max(...ps.map((p) => p.portfolioMarginRatio!)) : null,
    positions: group(ps.flatMap((p) => p.positions)).map(mergePositions),
    balances: group(ps.flatMap((p) => p.balances)).map((legs) => ({
      coin: legs[0].coin,
      total: sumDecimals(legs.map((l) => l.total))!,
      hold: sumDecimals(legs.map((l) => l.hold))!,
    })),
    markets: Object.assign({}, ...ps.map((p) => p.markets)),
    fetchedAt: ps.length === 0 ? null : Math.max(...ps.map((p) => p.fetchedAt)),
    contributing: contributing.map((c) => c.address),
    missing,
    complete,
  }
}
