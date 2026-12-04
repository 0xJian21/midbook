import { underlyingOf } from "./hedge"

// Funding and fee history from the public info API, and everything derived from it.
//
// Signs, spelled out because the app has two conventions:
//   FundingEvent.usd  positive = received by the user (HL userFunding `usdc`).
//   FeeEvent.usd      positive = paid by the user (HL userFills `fee`, builder fee included).
//   PerpPosition.cumFunding.sinceOpen is the OPPOSITE of FundingEvent.usd (positive = paid). Do not mix.
//
// The info `portfolio` endpoint is deliberately not used. Its pnlHistory is total account PnL (price PnL
// plus funding plus fees, perp and spot), which is not "funding − fees".
//
// Days are LOCAL calendar days. `dayStart` is the only bucketing helper and `dayLabel` is the only
// labelling helper, so a bucket and its label cannot disagree.

export type FundingEvent = { time: number; coin: string; usd: number }
// coin is the underlying (perp name, or the spot base through UETH → ETH), or null when it cannot be mapped.
export type FeeEvent = { time: number; coin: string | null; usd: number }

export type History = {
  funding: FundingEvent[]
  fees: FeeEvent[]
  // Some fills paid their fee in a token other than USDC; those are not counted.
  otherTokenFees: boolean
  // First and last included local day (midnight ms). The window is clamped when a source was truncated.
  windowStart: number
  lastDay: number
  // First local day with any event (or lastDay with none). "All" starts here, not 365 days back, so a young
  // account is not padded with a year of empty days. Days from here on with no events are real zeros.
  firstDay: number
  truncated: { fills: boolean; funding: boolean }
  fetchedAt: number
}

export type Range = "7D" | "30D" | "All"

export const FILLS_CAP = 2000
export const FUNDING_PAGE_SIZE = 500
export const FUNDING_MAX_PAGES = 20
export const HISTORY_DAYS = 365
export const WEEKLY_AFTER_DAYS = 60

export const dayStart = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
// Calendar arithmetic, not +24h, so a DST day cannot shift a bucket.
export const addDays = (dayMs: number, n: number) => {
  const d = new Date(dayMs)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime()
}
const labelFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
export const dayLabel = (ms: number) => labelFmt.format(new Date(ms))

// ---- Building a History from raw API responses ----

export type RawFunding = { time: number; hash: string; delta: { type: string; coin: string; usdc: string } }
export type RawFill = { time: number; coin: string; fee: string; feeToken: string }

// Pages forward with startTime = last time (inclusive), then drops entries already seen, so nothing is
// lost or doubled when several entries share the boundary millisecond.
export async function collectFunding(
  fetchPage: (startTime: number) => Promise<RawFunding[]>,
  startTime: number,
  maxPages = FUNDING_MAX_PAGES,
  pageSize = FUNDING_PAGE_SIZE,
): Promise<{ entries: RawFunding[]; capped: boolean }> {
  const seen = new Set<string>()
  const entries: RawFunding[] = []
  let start = startTime
  let full = false
  for (let page = 0; page < maxPages; page++) {
    const rows = await fetchPage(start)
    let fresh = 0
    for (const r of rows) {
      const k = `${r.time}|${r.hash}|${r.delta.coin}`
      if (seen.has(k)) continue
      seen.add(k)
      fresh++
      if (r.delta.type === "funding") entries.push(r)
    }
    full = rows.length >= pageSize
    if (!full) return { entries, capped: false }
    // A full page with nothing new cannot advance: stop rather than loop.
    if (fresh === 0) return { entries, capped: true }
    start = rows[rows.length - 1].time
  }
  return { entries, capped: full }
}

export function buildHistory(
  raw: { funding: { time: number; coin: string; usdc: string }[]; fills: RawFill[]; fundingCapped: boolean; spotBase: Record<string, string> },
  now: number,
): History {
  const today = dayStart(now)
  let windowStart = dayStart(addDays(today, -HISTORY_DAYS))
  let lastDay = today
  const truncated = { fills: false, funding: false }
  if (raw.fills.length >= FILLS_CAP) {
    // The oldest returned day is only partly covered, so the window starts the day after.
    const oldest = Math.min(...raw.fills.map((f) => f.time))
    windowStart = Math.max(windowStart, Math.min(addDays(dayStart(oldest), 1), today))
    truncated.fills = true
  }
  if (raw.fundingCapped && raw.funding.length > 0) {
    // Pages run oldest to newest, so a cap loses the recent end. The last day is partly covered: exclude it.
    const newest = Math.max(...raw.funding.map((f) => f.time))
    lastDay = Math.max(windowStart, addDays(dayStart(newest), -1))
    truncated.funding = true
  }
  const end = addDays(lastDay, 1)
  const inWindow = (t: number) => t >= windowStart && t < end

  let otherTokenFees = false
  const fees: FeeEvent[] = []
  for (const f of raw.fills) {
    if (!inWindow(f.time)) continue
    if (f.feeToken !== "USDC") {
      otherTokenFees = true
      continue
    }
    const base = raw.spotBase[f.coin]
    const coin = base !== undefined ? underlyingOf(base) : f.coin.startsWith("@") || f.coin.includes("/") ? null : f.coin
    fees.push({ time: f.time, coin, usd: Number(f.fee) })
  }
  const funding = raw.funding.filter((f) => inWindow(f.time)).map((f) => ({ time: f.time, coin: f.coin, usd: Number(f.usdc) }))
  const times = [...funding, ...fees].map((e) => e.time)
  return {
    funding,
    fees,
    otherTokenFees,
    windowStart,
    lastDay,
    firstDay: times.length === 0 ? lastDay : dayStart(Math.min(...times)),
    truncated,
    fetchedAt: now,
  }
}

// Map a spot fill coin name ("@107", "PURR/USDC") to its base token name, from spotMeta.
export function spotBaseNames(meta: { tokens: { name: string }[]; universe: { name: string; tokens: number[] }[] }): Record<string, string> {
  const out: Record<string, string> = {}
  meta.universe.forEach((u, i) => {
    const base = meta.tokens[u.tokens[0]]?.name
    if (base === undefined) return
    out[`@${i}`] = base
    out[u.name] = base
  })
  return out
}

// null = at least one selected address has no history (loading or failed): never a partial sum.
export function aggregateHistories(selected: (History | null)[]): History | null {
  if (selected.length === 0 || selected.some((h) => h === null)) return null
  const hs = selected as History[]
  const windowStart = Math.max(...hs.map((h) => h.windowStart))
  const lastDay = Math.max(windowStart, Math.min(...hs.map((h) => h.lastDay)))
  const end = addDays(lastDay, 1)
  const inWindow = (t: number) => t >= windowStart && t < end
  return {
    firstDay: Math.min(lastDay, Math.max(windowStart, Math.min(...hs.map((h) => h.firstDay)))),
    funding: hs.flatMap((h) => h.funding).filter((f) => inWindow(f.time)),
    fees: hs.flatMap((h) => h.fees).filter((f) => inWindow(f.time)),
    otherTokenFees: hs.some((h) => h.otherTokenFees),
    windowStart,
    lastDay,
    truncated: { fills: hs.some((h) => h.truncated.fills), funding: hs.some((h) => h.truncated.funding) },
    fetchedAt: Math.max(...hs.map((h) => h.fetchedAt)),
  }
}

// ---- Net PnL ----

export type Components = { funding: number | null; lending: number | null; fees: number | null }

// Lending has no public per-day source (borrowLendUserState only has the current value), so it is
// not an included component: it is shown as '—' and never counted as $0.
export const INCLUDED = ["funding", "fees"] as const
export const netLabel = () => "NET PNL · funding − fees"

// Fees are a cost (positive number). Net = funding − fees over the included components only.
// This is fees, not slippage: userFills has the execution price but no reference mid at trade time,
// so slippage cannot be computed from public data.
export function netPnl(c: Components): number | null {
  if (c.funding === null || c.fees === null) return null
  return c.funding - c.fees
}

// ---- Series ----

export type DayPoint = { day: number; days: number; funding: number; fees: number; net: number }

function rangeDays(h: History, range: Range): number[] {
  const n = range === "7D" ? 7 : 30
  const first = range === "All" ? h.firstDay : Math.max(h.windowStart, addDays(h.lastDay, -(n - 1)))
  const days: number[] = []
  for (let d = first; d <= h.lastDay; d = addDays(d, 1)) days.push(d)
  return days
}

export function dailyPoints(h: History | null, range: Range): DayPoint[] | null {
  if (h === null) return null
  const days = rangeDays(h, range)
  const idx = new Map(days.map((d, i) => [d, i]))
  const pts = days.map((day) => ({ day, days: 1, funding: 0, fees: 0, net: 0 }))
  for (const f of h.funding) {
    const i = idx.get(dayStart(f.time))
    if (i !== undefined) pts[i].funding += f.usd
  }
  for (const f of h.fees) {
    const i = idx.get(dayStart(f.time))
    if (i !== undefined) pts[i].fees += f.usd
  }
  for (const p of pts) p.net = p.funding - p.fees
  return pts
}

export const isWeekly = (h: History, range: Range) =>
  range === "All" && rangeDays(h, range).length > WEEKLY_AFTER_DAYS

const mondayOf = (day: number) => {
  const d = new Date(day)
  return addDays(day, -((d.getDay() + 6) % 7))
}

export function groupWeekly(points: DayPoint[]): DayPoint[] {
  const by = new Map<number, DayPoint>()
  for (const p of points) {
    const k = mondayOf(p.day)
    const w = by.get(k)
    if (w) {
      w.days += p.days
      w.funding += p.funding
      w.fees += p.fees
      w.net += p.net
    } else by.set(k, { ...p, day: k })
  }
  return [...by.values()]
}

export const cumulative = (points: DayPoint[]) => {
  let run = 0
  return points.map((p) => ({ day: p.day, value: (run += p.net) }))
}

export const sumPoints = (points: DayPoint[]): Components => ({
  funding: points.reduce((s, p) => s + p.funding, 0),
  lending: null,
  fees: points.reduce((s, p) => s + p.fees, 0),
})

// Per-coin funding and fees over the range. unattributedFees = fees in the range that could not be
// mapped to any coin: they count in the account total but in no strategy row.
export function strategyComponents(h: History | null, range: Range, coin: string): Components & { unattributedFees: number } {
  if (h === null) return { funding: null, lending: null, fees: null, unattributedFees: 0 }
  const days = new Set(rangeDays(h, range))
  const inRange = (t: number) => days.has(dayStart(t))
  const sum = (xs: { time: number; usd: number }[]) => xs.filter((x) => inRange(x.time)).reduce((s, x) => s + x.usd, 0)
  return {
    funding: sum(h.funding.filter((f) => f.coin === coin)),
    lending: null,
    fees: sum(h.fees.filter((f) => f.coin === coin)),
    unattributedFees: sum(h.fees.filter((f) => f.coin === null)),
  }
}

// ---- APR ----

// Capital = the aggregate account value of the ticked addresses (today's value, used for every day).
export function capitalOf(accountValue: string | null): number | null {
  if (accountValue === null) return null
  const v = Number(accountValue)
  return Number.isFinite(v) && v > 0 ? v : null
}

// APR in percent = net / capital, scaled from `days` days to a 365-day year. Simple, not compounded.
export function apr(net: number | null, days: number, capital: number | null): number | null {
  if (net === null || capital === null || capital <= 0 || days <= 0) return null
  return (net / capital) * (365 / days) * 100
}

// Exactly 3 y-ticks including 0 (or one tick when everything is 0).
export function yTicks(values: number[]): number[] {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  if (min === 0 && max === 0) return [0]
  if (min < 0 && max > 0) return [min, 0, max]
  if (min === 0) return [0, max / 2, max]
  return [min, min / 2, 0]
}

// ---- Chart data ----

export type Unit = "usd" | "apr"
export type ChartKind = "cumulative" | "daily"
export type Datum = { day: number; label: string; days: number; value: number; funding: number; fees: number }

// One chart point per daily (or weekly) point, all in the chosen unit so the axis and tooltip agree.
// APR uses today's capital for every point. A daily bar is its day annualised; a cumulative point is the
// running total annualised over the days elapsed so far.
export function chartData(points: DayPoint[], kind: ChartKind, unit: Unit, capital: number | null): Datum[] {
  const conv = (v: number, days: number) => (unit === "usd" ? v : (apr(v, days, capital) ?? 0))
  if (kind === "daily") {
    return points.map((p) => ({
      day: p.day,
      label: dayLabel(p.day),
      days: p.days,
      value: conv(p.net, p.days),
      funding: conv(p.funding, p.days),
      fees: conv(0 - p.fees, p.days),
    }))
  }
  let net = 0
  let funding = 0
  let fees = 0
  let elapsed = 0
  return points.map((p) => {
    net += p.net
    funding += p.funding
    fees += p.fees
    elapsed += p.days
    return {
      day: p.day,
      label: dayLabel(p.day),
      days: elapsed,
      value: conv(net, elapsed),
      funding: conv(funding, elapsed),
      fees: conv(0 - fees, elapsed),
    }
  })
}
