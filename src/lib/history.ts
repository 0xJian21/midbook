import { snapPct, snapUsd } from "./format.ts"
import { underlyingOf } from "./hedge.ts"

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
  // The range this was fetched for. Fetching that range again cannot reach further back than it did.
  range: Range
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
  fillsLimit?: string | null
  fetchedAt: number
}

export const RANGE_WIDTH: Record<Range, number> = { "7D": 0, "30D": 1, All: 2 }

// userFillsByTime returns at most 2000 fills per call.
export const FILLS_CAP = 2000
// All pages back at most this many calls beyond the last 30 days (the 30D window itself is never capped).
export const FILLS_MAX_PAGES = 25
export const FILLS_LIMIT = `${FILLS_MAX_PAGES} pages of ${FILLS_CAP} fills beyond the last 30 days`
const FILLS_WINDOW_DAYS = 30
const FILLS_PARALLEL_DAYS = 5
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
export type Range = "7D" | "30D" | "All"

// First local day a range needs: 7D = today and the 6 days before, 30D = 29 before, All = 365 before.
export const rangeStart = (range: Range, now: number) =>
  addDays(dayStart(now), -(range === "7D" ? 6 : range === "30D" ? 29 : HISTORY_DAYS))
const labelFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
export const dayLabel = (ms: number) => labelFmt.format(new Date(ms))

// ---- Building a History from raw API responses ----

export type RawFunding = { time: number; hash: string; delta: { type: string; coin: string; usdc: string } }
export type RawFill = { time: number; coin: string; fee: string; feeToken: string; tid?: number; hash?: string; px?: string; sz?: string }

// Pages forward with startTime = last time (inclusive), then drops entries already seen, so nothing is
// lost or doubled when several entries share the boundary millisecond. Hyperliquid returns the EARLIEST
// rows of [startTime, endTime], so a cap loses the newest end of the range, which is why the capped
// All path below does not use this on its own.
async function pageForward<T extends { time: number }>(
  fetchPage: (startTime: number) => Promise<T[]>,
  startTime: number,
  keyOf: (r: T) => string,
  maxPages: number,
  pageSize: number,
): Promise<{ rows: T[]; capped: boolean; pages: number }> {
  const seen = new Set<string>()
  const rows: T[] = []
  let start = startTime
  let full = false
  for (let page = 0; page < maxPages; page++) {
    const got = await fetchPage(start)
    let fresh = 0
    for (const r of got) {
      const k = keyOf(r)
      if (seen.has(k)) continue
      seen.add(k)
      fresh++
      rows.push(r)
    }
    full = got.length >= pageSize
    if (!full) return { rows, capped: false, pages: page + 1 }
    // A full page with nothing new cannot advance: stop rather than loop.
    if (fresh === 0) return { rows, capped: true, pages: page + 1 }
    start = got[got.length - 1].time
  }
  return { rows, capped: full, pages: maxPages }
}

const fundingKey = (r: RawFunding) => `${r.time}|${r.hash}|${r.delta.coin}`

async function walkFunding(
  fetchPage: (startTime: number) => Promise<RawFunding[]>,
  startTime: number,
  maxPages: number,
  pageSize: number,
) {
  const r = await pageForward(fetchPage, startTime, fundingKey, maxPages, pageSize)
  return { entries: r.rows.filter((e) => e.delta.type === "funding"), capped: r.capped, pages: r.pages }
}

// Oldest-first from startTime. Pass maxPages = Infinity for a range that must be complete (7D, 30D).
export async function collectFunding(
  fetchPage: (startTime: number) => Promise<RawFunding[]>,
  startTime: number,
  maxPages = FUNDING_MAX_PAGES,
  pageSize = FUNDING_PAGE_SIZE,
): Promise<{ entries: RawFunding[]; capped: boolean }> {
  const { entries, capped } = await walkFunding(fetchPage, startTime, maxPages, pageSize)
  return { entries, capped }
}

const NEWEST_FIRST_SPAN_DAYS = 32

// Newest-first, for when the oldest-first walk would hit the page cap. Collects whole windows of days
// backwards from today, each window by walking forward inside [start, end]. A window that does not fit
// in the pages left is halved and retried, and a window that still cannot be finished is dropped, so the
// retained events are always contiguous from `now` backwards: capped === true means the missing data is
// at the OLD end.
export async function collectFundingNewestFirst(
  fetchPage: (startTime: number, endTime?: number) => Promise<RawFunding[]>,
  now: number,
  from: number,
  maxPages = FUNDING_MAX_PAGES,
  pageSize = FUNDING_PAGE_SIZE,
  endTime?: number,
): Promise<{ entries: RawFunding[]; capped: boolean }> {
  const entries: RawFunding[] = []
  let pagesLeft = maxPages
  let span = NEWEST_FIRST_SPAN_DAYS
  let top = addDays(dayStart(now), 1) // exclusive upper day still to collect
  let end = endTime // inclusive endTime of the window; undefined = now
  while (top > from) {
    const start = Math.max(from, addDays(top, -span))
    const r = await walkFunding((s) => fetchPage(s, end), start, pagesLeft, pageSize)
    if (r.capped) {
      if (span === 1) return { entries, capped: true }
      span = Math.ceil(span / 2)
      continue
    }
    entries.push(...r.entries)
    pagesLeft -= r.pages
    if (pagesLeft <= 0 && start > from) return { entries, capped: true }
    top = start
    end = start - 1
  }
  return { entries, capped: false }
}

// All: one oldest-first pass when it fits the page cap, otherwise the newest-first collection.
export async function collectFundingAll(
  fetchPage: (startTime: number, endTime?: number) => Promise<RawFunding[]>,
  now: number,
  from: number,
  maxPages = FUNDING_MAX_PAGES,
  pageSize = FUNDING_PAGE_SIZE,
): Promise<{ entries: RawFunding[]; capped: boolean }> {
  const forward = await collectFunding((s) => fetchPage(s), from, maxPages, pageSize)
  if (!forward.capped) return forward
  return collectFundingNewestFirst(fetchPage, now, from, maxPages, pageSize)
}

const fillKey = (f: RawFill) => [f.time, f.coin, f.fee, f.tid, f.hash, f.px, f.sz].join("|")

const dedupeFills = (rows: RawFill[]) => {
  const seen = new Set<string>()
  return rows.filter((f) => {
    const k = fillKey(f)
    return !seen.has(k) && !!seen.add(k)
  })
}

type FillPage =(startTime: number, endTime?: number) => Promise<RawFill[]>

// One window [start, end] of fills, complete unless maxPages runs out. Pages forward from the last time seen
// when a page is oldest-first; when a page is newest-first (or a forward retry only repeats itself), pages
// older with endTime = the oldest time seen - 1. Rows are deduped, so boundary milliseconds are not doubled.
async function walkFills(fetchPage: FillPage, start: number, end: number | undefined, maxPages: number, pageSize: number) {
  const seen = new Set<string>()
  const rows: RawFill[] = []
  let s = start
  let e = end
  let back = false
  for (let pages = 1; ; pages++) {
    const got = await fetchPage(s, e)
    let fresh = 0
    for (const r of got) {
      const k = fillKey(r)
      if (seen.has(k)) continue
      seen.add(k)
      rows.push(r)
      fresh++
    }
    if (got.length < pageSize || (back && fresh === 0)) return { rows, capped: false, pages }
    if (pages >= maxPages) return { rows, capped: true, pages }
    if (!back && fresh > 0 && got[0].time <= got[got.length - 1].time) {
      s = got[got.length - 1].time
      continue
    }
    back = true
    s = start
    e = Math.min(...rows.map((r) => r.time)) - 1
    if (e < start) return { rows, capped: false, pages }
  }
}

// Fills from `from` to now. [mustFrom, now] is always collected completely (7D and 30D pass mustFrom = from).
// Older windows of 30 days, newest first, follow until `from` or the page cap, so what is lost is always
// the OLD end and the retained fills are contiguous.
export async function collectFills(
  fetchPage: FillPage,
  from: number,
  mustFrom = from,
  maxPages = FILLS_MAX_PAGES,
  pageSize = FILLS_CAP,
  now?: number,
): Promise<{ fills: RawFill[]; capped: boolean; limit: string | null }> {
  // With `now`, the must-have range is split into windows walked in parallel: one dense wallet is otherwise a chain of
  // dependent pages. Windows share no boundary millisecond after the first, and rows are deduped anyway.
  const starts: number[] = []
  for (let s = mustFrom; s === mustFrom || (now !== undefined && s < now); s = addDays(s, FILLS_PARALLEL_DAYS)) starts.push(s)
  const windows = await Promise.all(
    starts.map((s, i) => walkFills(fetchPage, s, i + 1 < starts.length ? starts[i + 1] - 1 : undefined, Infinity, pageSize)),
  )
  const fills = dedupeFills(windows.flatMap((w) => w.rows))
  let top = mustFrom
  let pagesLeft = maxPages
  while (top > from) {
    const start = Math.max(from, addDays(top, -FILLS_WINDOW_DAYS))
    const r = await walkFills(fetchPage, start, top - 1, pagesLeft, pageSize)
    if (r.capped) return { fills, capped: true, limit: FILLS_LIMIT }
    const have = new Set(fills.map(fillKey))
    fills.push(...r.rows.filter((f) => !have.has(fillKey(f))))
    pagesLeft -= r.pages
    if (pagesLeft <= 0 && start > from) return { fills, capped: true, limit: FILLS_LIMIT }
    top = start
  }
  // A finished walk is complete even past 10,000 fills: the info API does not stop at that count.
  // Only a page cap sets capped.
  return { fills, capped: false, limit: null }
}

export function buildHistory(
  raw: {
    funding: { time: number; coin: string; usdc: string }[]
    fills: RawFill[]
    // True when the OLDEST days of that source are missing (the funding or fills page cap).
    fundingCapped: boolean
    fillsCapped: boolean
    // What clipped the fills, named in the note (see collectFills).
    fillsLimit?: string | null
    spotBase: Record<string, string>
  },
  now: number,
  range: Range = "All",
): History {
  const today = dayStart(now)
  let windowStart = rangeStart(range, now)
  const lastDay = today
  const truncated = { fills: false, funding: false }
  // Both sources keep the newest data and lose the oldest, so each clamp moves the window start. Funding and
  // fees then share one window (the tighter clip): periods are never mixed.
  const clampAfterOldest = (times: number[]) => {
    // The oldest retained day is only partly covered, so the window starts the day after it.
    const oldest = Math.min(...times)
    windowStart = Math.max(windowStart, Math.min(addDays(dayStart(oldest), 1), today))
  }
  if (raw.fillsCapped && raw.fills.length > 0) {
    clampAfterOldest(raw.fills.map((f) => f.time))
    truncated.fills = true
  }
  if (raw.fundingCapped && raw.funding.length > 0) {
    clampAfterOldest(raw.funding.map((f) => f.time))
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
    range,
    funding,
    fees,
    otherTokenFees,
    windowStart,
    lastDay,
    firstDay: times.length === 0 ? lastDay : dayStart(Math.min(...times)),
    truncated,
    fillsLimit: truncated.fills ? (raw.fillsLimit ?? null) : null,
    fetchedAt: now,
  }
}

// A cached History can serve a range when it reaches today and either starts at or before the range's first
// day, or a second fetch could not reach further back. A complete 30D covers a later 7D; a complete All covers
// 7D and 30D. A 7D/30D fetch comes from by-time endpoints, so when it starts late the source itself ran out and
// any narrower range gets the same. An All clipped by the fills page cap is different: it does not
// cover a 30D that starts in November, which is fetched again from its own start. All itself is final.
export const coversRange = (h: History, range: Range, now: number) =>
  h.lastDay >= dayStart(now) &&
  (h.windowStart <= rangeStart(range, now) ||
    (RANGE_WIDTH[h.range] >= RANGE_WIDTH[range] && (h.range !== "All" || range === "All")))

// The covering entry with the latest start, i.e. the one fetched for the tightest range.
export function pickHistory(items: History[], range: Range, now: number): History | null {
  const ok = items.filter((h) => coversRange(h, range, now))
  return ok.length === 0 ? null : ok.reduce((a, b) => (b.windowStart > a.windowStart ? b : a))
}

// When the window is shorter than the selected range because a source was clipped, the days actually shown.
// 7D/30D are limited when the window starts after the range's first day; All when anything was clipped.
// All of a young account that was not clipped is not a limitation: its first event is simply when it started.
export function historyLimit(h: History, range: Range): { from: number; to: number } | null {
  const limited =
    range === "All"
      ? h.truncated.fills || h.truncated.funding
      : h.windowStart > addDays(h.lastDay, -(range === "7D" ? 6 : 29))
  return limited ? { from: h.windowStart, to: h.lastDay } : null
}

export const limitedText = ({ from, to }: { from: number; to: number }) =>
  `Showing ${from === to ? dayLabel(from) : `${dayLabel(from)}–${dayLabel(to)}`} (limited by available history)`

// Plain-language notes under the headline. A clipped source always loses its OLDEST days. The clip notes
// only appear when they limit the selected range: a clipped All that still covers 30D says nothing on 30D.
export function historyNotes(h: History, limited: boolean): string[] {
  const notes: string[] = []
  if (limited) {
    if (h.truncated.fills) notes.push(`History starts ${dayLabel(h.windowStart)} (fills limit: ${h.fillsLimit ?? FILLS_LIMIT})`)
    if (h.truncated.funding) notes.push(`Oldest funding days are missing (page limit). Showing from ${dayLabel(h.windowStart)}.`)
    notes.push("The selected range is limited to the history available.")
  }
  if (h.otherTokenFees) notes.push("Some fills paid fees in another token and are not counted.")
  return notes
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
    range: hs.map((h) => h.range).reduce((a, b) => (RANGE_WIDTH[b] > RANGE_WIDTH[a] ? b : a)),
    firstDay: Math.min(lastDay, Math.max(windowStart, Math.min(...hs.map((h) => h.firstDay)))),
    funding: hs.flatMap((h) => h.funding).filter((f) => inWindow(f.time)),
    fees: hs.flatMap((h) => h.fees).filter((f) => inWindow(f.time)),
    otherTokenFees: hs.some((h) => h.otherTokenFees),
    windowStart,
    lastDay,
    truncated: { fills: hs.some((h) => h.truncated.fills), funding: hs.some((h) => h.truncated.funding) },
    fillsLimit: hs.find((h) => h.fillsLimit)?.fillsLimit ?? null,
    fetchedAt: Math.max(...hs.map((h) => h.fetchedAt)),
  }
}

// ---- Net PnL ----

export type Components = { funding: number | null; lending: number | null; fees: number | null }

// Lending has no public per-day source (borrowLendUserState only has the current value), so it is
// not a component of net PnL: it is shown as '—' and never counted as $0.

// The line under the headline. The "NET PNL" header label sits above it.
export const netLabel = () => "Funding − fees"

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

// A non-zero y-tick closer to $0 than this fraction of the domain span would overlap the $0 label.
export const MIN_TICK_GAP = 0.15

// The plotted y-domain: the data min and max, always including 0. Independent of which ticks are drawn.
export function yDomain(values: number[]): [number, number] {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  return min === 0 && max === 0 ? [-1, 1] : [min, max]
}

// Up to 3 y-ticks including 0 (or one tick when everything is 0). A non-zero tick that is too close to 0
// or that reads the same as the zero label is skipped; the domain still comes from yDomain.
export function yTicks(values: number[], unit: Unit = "usd"): number[] {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  if (min === 0 && max === 0) return [0]
  const all = min < 0 && max > 0 ? [min, 0, max] : min === 0 ? [0, max / 2, max] : [min, min / 2, 0]
  const span = max - min
  const zero = tickLabel(0, unit)
  return all.filter((t) => t === 0 || (Math.abs(t) / span >= MIN_TICK_GAP && tickLabel(t, unit) !== zero))
}

// Keeps the cadence of `interval = every - 1` (every `every`th label from the first) and always ends on the last label.
// A last cadence tick closer to the end than `minGap` px across `plotWidth` is dropped so the two labels do not overlap.
export function xTickLabels(labels: string[], every: number, plotWidth: number, minGap = 48): string[] {
  if (labels.length === 0) return []
  const last = labels.length - 1
  const minDays = labelEvery(labels.length, plotWidth, minGap)
  const idxs = labels.map((_, i) => i).filter((i) => i % every === 0)
  if (idxs[idxs.length - 1] !== last) {
    while (idxs.length > 1 && last - idxs[idxs.length - 1] < minDays) idxs.pop()
    idxs.push(last)
  }
  return idxs.map((i) => labels[i])
}

// Smallest `every` that keeps adjacent x labels at least `minGap` px apart across `plotWidth`. Pure: no text measurement.
export function labelEvery(count: number, plotWidth: number, minGap = 48): number {
  if (count < 2 || plotWidth <= 0) return 1
  return Math.max(1, Math.ceil((minGap * (count - 1)) / plotWidth))
}

// ---- Chart data ----

export type Unit = "usd" | "apr"

// Axis tick text: no plus sign, and a bare "$0" / "0%" on the baseline. Tooltips keep the sign.
export const tickLabel = (v: number, unit: Unit) => {
  const text = (unit === "usd" ? snapUsd(v) : snapPct(v)).replace(/^\+/, "")
  return text === "$0.00" ? "$0" : text === "0.00%" ? "0%" : text
}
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
