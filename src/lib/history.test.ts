import { describe, expect, it } from "vitest"
import {
  addDays,
  aggregateHistories,
  apr,
  buildHistory,
  capitalOf,
  chartData,
  collectFills,
  collectFunding,
  collectFundingAll,
  collectFundingNewestFirst,
  historyLimit,
  historyNotes,
  coversRange,
  cumulative,
  dailyPoints,
  dayLabel,
  dayStart,
  groupWeekly,
  isWeekly,
  limitedText,
  netLabel,
  netPnl,
  pickHistory,
  rangeStart,
  strategyComponents,
  sumPoints,
  tickLabel,
  xTickLabels,
  labelEvery,
  yDomain,
  yTicks,
  type History,
  type Range,
  type RawFunding,
} from "./history"

// Local-time construction, so these tests hold in any timezone.
const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime()

const hist = (o: Partial<History> = {}): History => ({
  range: "All",
  funding: [],
  fees: [],
  otherTokenFees: false,
  windowStart: at(12, 1, 0),
  lastDay: at(12, 10, 0),
  firstDay: o.windowStart ?? at(12, 1, 0),
  truncated: { fills: false, funding: false },
  fetchedAt: 1,
  ...o,
})

describe("net PnL", () => {
  it("is funding minus fees", () => {
    expect(netPnl({ funding: 12.5, lending: null, fees: 2 })).toBe(10.5)
  })
  it("does not count a null lending as $0 and is unchanged by it", () => {
    const without = netPnl({ funding: 10, lending: null, fees: 3 })
    expect(without).toBe(7)
    expect(netPnl({ funding: 10, lending: null, fees: 3 })).toBe(without)
    // Lending is not an included component today: even a real number there must not leak in.
    expect(netPnl({ funding: 10, lending: 5, fees: 3 })).toBe(7)
  })
  it("is null when an included component is unavailable", () => {
    expect(netPnl({ funding: null, lending: null, fees: 3 })).toBeNull()
    expect(netPnl({ funding: 10, lending: null, fees: null })).toBeNull()
  })
  it("sums an honest zero as 0", () => {
    expect(netPnl({ funding: 0, lending: null, fees: 0 })).toBe(0)
    expect(netPnl({ funding: 0, lending: null, fees: 4 })).toBe(-4)
  })
  it("labels the included components", () => {
    expect(netLabel()).toBe("Funding − fees")
  })
})

describe("buildHistory", () => {
  const now = at(12, 10, 15)
  it("keeps the userFunding sign (positive = received) and fee sign (positive = paid)", () => {
    const h = buildHistory(
      {
        funding: [{ time: at(12, 9), coin: "ETH", usdc: "1.5" }, { time: at(12, 9), coin: "BTC", usdc: "-0.5" }],
        fills: [{ time: at(12, 9), coin: "ETH", fee: "0.25", feeToken: "USDC" }],
        fundingCapped: false,
        fillsCapped: false,
        spotBase: {},
      },
      now,
    )
    expect(h.funding.map((f) => f.usd)).toEqual([1.5, -0.5])
    expect(h.fees.map((f) => f.usd)).toEqual([0.25])
    expect(h.lastDay).toBe(at(12, 10, 0))
  })
  it("maps @N spot fills to the underlying; unmapped fills keep coin null but still count", () => {
    const h = buildHistory(
      {
        funding: [],
        fills: [
          { time: at(12, 9), coin: "@107", fee: "1", feeToken: "USDC" },
          { time: at(12, 9), coin: "@999", fee: "2", feeToken: "USDC" },
          { time: at(12, 9), coin: "PURR/USDC", fee: "3", feeToken: "USDC" },
          { time: at(12, 9), coin: "BTC", fee: "4", feeToken: "USDC" },
        ],
        fundingCapped: false,
        fillsCapped: false,
        spotBase: { "@107": "UETH", "PURR/USDC": "PURR" },
      },
      now,
    )
    expect(h.fees.map((f) => f.coin)).toEqual(["ETH", null, "PURR", "BTC"])
    expect(sumPoints(dailyPoints(h, "All")!).fees).toBe(10)
  })
  it("does not sum fees paid in another token and flags it", () => {
    const h = buildHistory(
      {
        funding: [],
        fills: [
          { time: at(12, 9), coin: "ETH", fee: "1", feeToken: "USDC" },
          { time: at(12, 9), coin: "ETH", fee: "9", feeToken: "HYPE" },
        ],
        fundingCapped: false,
        fillsCapped: false,
        spotBase: {},
      },
      now,
    )
    expect(h.otherTokenFees).toBe(true)
    expect(h.fees.map((f) => f.usd)).toEqual([1])
  })
  it("does not flag another-token fees from fills outside the window", () => {
    const fills = [
      ...Array.from({ length: 1999 }, (_, i) => ({ time: at(12, 6) + i, coin: "ETH", fee: "0.01", feeToken: "USDC" })),
      // Oldest fill, on the clamped-off first day: not in any figure, so no note about it either.
      { time: at(12, 5), coin: "ETH", fee: "1", feeToken: "HYPE" },
    ]
    const h = buildHistory({ funding: [], fills, fundingCapped: false, fillsCapped: true, spotBase: {} }, now)
    expect(h.truncated.fills).toBe(true)
    expect(h.otherTokenFees).toBe(false)
  })
  it("clamps the window to after the oldest fill when userFills hits the 2000 cap", () => {
    const fills = Array.from({ length: 2000 }, (_, i) => ({
      time: at(12, 5) + i,
      coin: "ETH",
      fee: "0.01",
      feeToken: "USDC",
    }))
    const h = buildHistory({ funding: [{ time: at(12, 2), coin: "ETH", usdc: "9" }], fills, fundingCapped: false, fillsCapped: true, spotBase: {} }, now)
    expect(h.truncated.fills).toBe(true)
    expect(h.windowStart).toBe(at(12, 6, 0))
    // Funding older than the window is dropped too, so both sources cover the same days.
    expect(h.funding).toEqual([])
  })
  it("does not clamp below 2000 fills", () => {
    const h = buildHistory({ funding: [], fills: [{ time: at(12, 5), coin: "ETH", fee: "1", feeToken: "USDC" }], fundingCapped: false, fillsCapped: false, spotBase: {} }, now)
    expect(h.truncated.fills).toBe(false)
    expect(h.windowStart).toBe(dayStart(addDays(dayStart(now), -365)))
    // All starts at the first event, not a year back.
    expect(h.firstDay).toBe(at(12, 5, 0))
    expect(dailyPoints(h, "All")).toHaveLength(6)
  })
  it("when the funding page cap was hit, drops the OLDEST days and keeps lastDay on today", () => {
    const h = buildHistory(
      {
        funding: [{ time: at(12, 3, 9), coin: "ETH", usdc: "1" }, { time: at(12, 9, 9), coin: "ETH", usdc: "2" }],
        fills: [],
        fundingCapped: true,
        fillsCapped: false,
        spotBase: {},
      },
      now,
    )
    expect(h.truncated.funding).toBe(true)
    // The oldest retained day is only partly covered, so the window starts the day after it.
    expect(h.windowStart).toBe(at(12, 4, 0))
    expect(h.lastDay).toBe(at(12, 10, 0))
    expect(h.funding.map((f) => f.usd)).toEqual([2])
  })
  it("starts the window at the selected range", () => {
    const base = { funding: [], fills: [], fundingCapped: false, fillsCapped: false, spotBase: {} }
    expect(buildHistory(base, now, "7D").windowStart).toBe(at(12, 4, 0))
    expect(buildHistory(base, now, "30D").windowStart).toBe(at(11, 11, 0))
    expect(buildHistory(base, now, "All").windowStart).toBe(rangeStart("All", now))
    expect(rangeStart("All", now)).toBe(dayStart(addDays(dayStart(now), -365)))
  })
  it("never mixes periods: funding back 30 days with fills capped to 4 recent days uses those 4 days only", () => {
    const step = (at(12, 10, 12) - at(12, 6, 0)) / 2000
    const fills = Array.from({ length: 2000 }, (_, i) => ({ time: at(12, 6, 0) + Math.floor(i * step), coin: "ETH", fee: "0.001", feeToken: "USDC" }))
    const funding = Array.from({ length: 30 }, (_, i) => ({ time: at(12, 10 - i, 6), coin: "ETH", usdc: "1" }))
    const h = buildHistory({ funding, fills, fundingCapped: false, fillsCapped: true, spotBase: {} }, now, "All")
    // Oldest fill is on Dec 6, so fees are only known from Dec 7: Dec 7, 8, 9, 10 = 4 days.
    expect(h.windowStart).toBe(at(12, 7, 0))
    expect(h.lastDay).toBe(at(12, 10, 0))
    for (const range of ["7D", "30D", "All"] as const) {
      const pts = dailyPoints(h, range)!
      expect(pts.map((p) => dayLabel(p.day))).toEqual(["Dec 7", "Dec 8", "Dec 9", "Dec 10"])
      // 4 days of funding at $1, no older funding in the net.
      expect(sumPoints(pts).funding).toBe(4)
    }
    expect(h.funding).toHaveLength(4)
    expect(h.fees.every((f) => f.time >= at(12, 7, 0))).toBe(true)
  })
})

describe("collectFunding", () => {
  const entry = (time: number, hash = "h" + time) => ({ time, hash, delta: { type: "funding", coin: "ETH", usdc: "1" } })
  it("stops on a short page", async () => {
    const calls: number[] = []
    const r = await collectFunding(async (s) => (calls.push(s), [entry(1), entry(2)]), 0, 5, 500)
    expect(calls).toEqual([0])
    expect(r).toEqual({ entries: [entry(1), entry(2)], capped: false })
  })
  it("pages from the last time and drops the duplicate on the boundary millisecond", async () => {
    const pages = [[entry(1), entry(2), entry(3)], [entry(3), entry(4)]]
    const starts: number[] = []
    const r = await collectFunding(async (s) => (starts.push(s), pages.shift() ?? []), 0, 5, 3)
    expect(starts).toEqual([0, 3])
    expect(r.entries.map((e) => e.time)).toEqual([1, 2, 3, 4])
    expect(r.capped).toBe(false)
  })
  it("keeps two different entries that share the boundary millisecond", async () => {
    const pages = [[entry(1), entry(2, "a")], [entry(2, "a"), entry(2, "b")]]
    const r = await collectFunding(async () => pages.shift() ?? [], 0, 5, 2)
    expect(r.entries.map((e) => e.hash)).toEqual(["h1", "a", "b"])
  })
  it("marks capped at the page cap", async () => {
    let t = 0
    const r = await collectFunding(async () => [entry(++t), entry(++t)], 0, 3, 2)
    expect(r.capped).toBe(true)
    expect(r.entries).toHaveLength(6)
  })
  it("marks capped when a full page makes no progress", async () => {
    const r = await collectFunding(async () => [entry(1, "a"), entry(1, "b")], 0, 5, 2)
    expect(r.capped).toBe(true)
  })
  it("ignores non-funding deltas", async () => {
    const r = await collectFunding(async () => [{ time: 1, hash: "x", delta: { type: "other", coin: "ETH", usdc: "1" } }], 0, 5, 500)
    expect(r.entries).toEqual([])
  })
})

type Row = RawFunding
const row = (time: number, i = time): Row => ({ time, hash: `h${i}`, delta: { type: "funding", coin: "ETH", usdc: "1" } })
// A pager that behaves like Hyperliquid: the earliest `size` rows in [start, end].
const pager = (all: Row[], size: number, log: [number, number | undefined][] = []) => async (start: number, end?: number) => {
  log.push([start, end])
  return all.filter((r) => r.time >= start && (end === undefined || r.time <= end)).sort((a, b) => a.time - b.time).slice(0, size)
}
// 100 events per day on each of the last `days` days, ending today.
const dense = (now: number, days: number, perDay = 100): Row[] =>
  Array.from({ length: days * perDay }, (_, i) => {
    const day = addDays(dayStart(now), -Math.floor(i / perDay))
    return row(day + (i % perDay) * 60_000 + 1, i)
  })

describe("collectFundingNewestFirst", () => {
  const now = at(12, 10, 15)
  it("when it caps, keeps the newest events and drops the oldest", async () => {
    const all = dense(now, 100)
    const r = await collectFundingNewestFirst(pager(all, 500), now, rangeStart("All", now), 8, 500)
    expect(r.capped).toBe(true)
    const times = r.entries.map((e) => e.time)
    expect(Math.max(...times)).toBe(Math.max(...all.map((e) => e.time)))
    // Contiguous from today back: every event newer than the oldest retained one is present.
    const oldest = Math.min(...times)
    expect(r.entries).toHaveLength(all.filter((e) => e.time >= oldest).length)
    expect(oldest).toBeGreaterThan(Math.min(...all.map((e) => e.time)))
    expect(new Set(times).size).toBe(times.length)
  })
  it("is not capped when everything fits, and returns every event", async () => {
    const all = dense(now, 40)
    const r = await collectFundingNewestFirst(pager(all, 500), now, rangeStart("All", now), 20, 500)
    expect(r.capped).toBe(false)
    expect(r.entries).toHaveLength(all.length)
  })
  it("keeps boundary-millisecond duplicates out", async () => {
    const all = [row(at(12, 10, 1), 1), row(at(12, 9, 1), 2), row(at(12, 9, 1), 2)]
    const r = await collectFundingNewestFirst(pager(all, 500), now, rangeStart("All", now), 20, 500)
    expect(r.entries).toHaveLength(2)
  })
})

describe("collectFundingAll", () => {
  const now = at(12, 10, 15)
  it("walks forward when it fits (one pass)", async () => {
    const log: [number, number | undefined][] = []
    const r = await collectFundingAll(pager(dense(now, 3), 500, log), now, rangeStart("All", now), 20, 500)
    expect(r.capped).toBe(false)
    expect(r.entries).toHaveLength(300)
    expect(log.every(([, end]) => end === undefined)).toBe(true)
  })
  it("capped: the retained slice includes today, the missing days are the oldest", async () => {
    const all = dense(now, 300)
    const r = await collectFundingAll(pager(all, 500), now, rangeStart("All", now), 20, 500)
    expect(r.capped).toBe(true)
    const times = r.entries.map((e) => e.time)
    expect(Math.max(...times)).toBe(Math.max(...all.map((e) => e.time)))
    expect(dayStart(Math.max(...times))).toBe(dayStart(now))
  })
})

describe("collectFills", () => {
  const fill = (time: number, i: number) => ({ time, coin: "ETH", fee: "1", feeToken: "USDC", tid: i })
  it("pages forward until a short page, with no cap, and drops the boundary duplicate", async () => {
    const all = [1, 2, 3, 3, 4, 5, 6].map((t, i) => fill(t, i))
    const starts: number[] = []
    const r = await collectFills(async (s) => (starts.push(s), all.filter((f) => f.time >= s).slice(0, 3)), 0, 0, 25, 3)
    expect(r.fills).toHaveLength(7)
    expect(r.capped).toBe(false)
    expect(starts.length).toBeGreaterThan(2)
  })
  // A source that serves `size` fills per call, either end of [startTime, endTime].
  const api = (all: ReturnType<typeof fill>[], size: number, newestFirst: boolean) => {
    let calls = 0
    const fetchPage = async (s: number, e = Infinity) => {
      calls++
      const rows = all.filter((f) => f.time >= s && f.time <= e).sort((a, b) => a.time - b.time)
      return newestFirst ? rows.reverse().slice(0, size) : rows.slice(0, size)
    }
    return { fetchPage, calls: () => calls }
  }
  const day = 86_400_000
  const from = new Date(2026, 10, 5).getTime()
  const many = Array.from({ length: 2500 }, (_, i) => fill(from + i * 1_000_000, i))
  for (const newestFirst of [false, true]) {
    it(`collects more than one page inside the window (${newestFirst ? "newest" : "oldest"}-first pages)`, async () => {
      const { fetchPage } = api(many, 2000, newestFirst)
      const r = await collectFills(fetchPage, from)
      expect(r.fills).toHaveLength(2500)
      expect(new Set(r.fills.map((f) => f.tid)).size).toBe(2500)
      expect(Math.min(...r.fills.map((f) => f.time))).toBe(from)
      expect(r.capped).toBe(false)
      expect(r.limit).toBeNull()
    })
  }
  it("with now, walks the must-have range as parallel windows and returns every fill once", async () => {
    const start = new Date(2026, 10, 1).getTime()
    const now = new Date(2026, 10, 21, 12).getTime()
    const all = Array.from({ length: 60 }, (_, i) => fill(start + i * 8_000_000, i))
    let active = 0
    let peak = 0
    const fetchPage = async (s: number, e = Infinity) => {
      peak = Math.max(peak, ++active)
      await Promise.resolve()
      active--
      return all.filter((f) => f.time >= s && f.time <= e)
    }
    const r = await collectFills(fetchPage, start, start, 25, 2000, now)
    expect(peak).toBeGreaterThan(1)
    expect(r.fills).toHaveLength(60)
    expect(new Set(r.fills.map((f) => f.tid)).size).toBe(60)
    expect(r.capped).toBe(false)
  })
  it("dedupes fills that share the boundary millisecond", async () => {
    const same = Array.from({ length: 3 }, (_, i) => fill(1000, i))
    const { fetchPage } = api([...same, fill(2000, 9), fill(3000, 10)], 4, false)
    expect((await collectFills(fetchPage, 0, 0, 25, 4)).fills).toHaveLength(5)
  })
  it("a capped All keeps the newest days, covers the whole 30D window, and names the limit", async () => {
    const start30 = from
    const start365 = start30 - 100 * day
    // 100 fills a day for 130 days, oldest-first pages of 100.
    const all = Array.from({ length: 130 * 100 }, (_, i) => fill(start365 + Math.floor(i / 100) * day + (i % 100) * 1000, i))
    const { fetchPage } = api(all, 100, false)
    const thirty = await collectFills(fetchPage, start30)
    const r = await collectFills(fetchPage, start365, start30, 5, 100)
    expect(r.capped).toBe(true)
    expect(r.limit).toContain("pages")
    expect(r.fills.length).toBeGreaterThanOrEqual(thirty.fills.length)
    const oldest = Math.min(...r.fills.map((f) => f.time))
    expect(oldest).toBeLessThanOrEqual(start30)
    expect(oldest).toBeGreaterThan(start365)
    // Contiguous from the newest end: every retained day from the oldest on is complete.
    const dayCount = new Map<number, number>()
    for (const f of r.fills) dayCount.set(dayStart(f.time), (dayCount.get(dayStart(f.time)) ?? 0) + 1)
    expect([...dayCount.entries()].filter(([d]) => d > dayStart(oldest)).every(([, n]) => n === 100)).toBe(true)
  })
})

describe("coversRange and pickHistory", () => {
  const now = at(12, 10, 15)
  // Fetched for the 30D range unless a test says otherwise.
  const h = (from: number, to = at(12, 10, 0), range: Range = "30D") => hist({ windowStart: from, lastDay: to, range })
  it("covers a range when the window starts at or before the range start and reaches today", () => {
    expect(coversRange(h(at(12, 4, 0)), "7D", now)).toBe(true)
    // A late start from an All fetch does not cover 7D (a by-time fetch would reach further back)...
    expect(coversRange(h(at(12, 5, 0), at(12, 10, 0), "All"), "7D", now)).toBe(false)
    // ...but a 30D fetch that starts late was clipped by the source itself, and 7D cannot do better.
    expect(coversRange(h(at(12, 5, 0)), "7D", now)).toBe(true)
    expect(coversRange(h(at(12, 5, 0)), "All", now)).toBe(false)
    expect(coversRange(h(at(11, 11, 0)), "7D", now)).toBe(true)
    expect(coversRange(h(at(11, 11, 0)), "30D", now)).toBe(true)
    expect(coversRange(h(at(11, 11, 0)), "All", now)).toBe(false)
    expect(coversRange(h(rangeStart("All", now), at(12, 10, 0), "All"), "All", now)).toBe(true)
    // A cache that stops before today does not cover the requested end.
    expect(coversRange(h(at(11, 11, 0), at(12, 9, 0)), "7D", now)).toBe(false)
  })
  it("a capped All that starts after the 30D start does not cover 30D (refetch), but still covers 7D", () => {
    const capped = { ...h(at(12, 1, 0), at(12, 10, 0), "All"), truncated: { fills: true, funding: false } }
    expect(coversRange(capped, "30D", now)).toBe(false)
    expect(coversRange(capped, "7D", now)).toBe(true)
    expect(pickHistory([capped], "30D", now)).toBeNull()
    // Asking for All again would clip the same way, so the clipped All is the answer for All.
    expect(coversRange(capped, "All", now)).toBe(true)
    // Capped so late that even 7D is not covered.
    expect(coversRange({ ...capped, windowStart: at(12, 8, 0) }, "7D", now)).toBe(false)
  })
  it("picks the tightest covering entry (the one fetched for the range)", () => {
    const all = h(rangeStart("All", now), at(12, 10, 0), "All")
    const d30 = h(at(11, 11, 0))
    expect(pickHistory([all, d30], "30D", now)).toBe(d30)
    expect(pickHistory([all], "7D", now)).toBe(all)
    expect(pickHistory([d30], "All", now)).toBeNull()
    expect(pickHistory([], "7D", now)).toBeNull()
  })
})

describe("daily series", () => {
  const h = hist({
    funding: [
      { time: at(12, 2, 1), coin: "ETH", usd: 5 },
      { time: at(12, 2, 23), coin: "BTC", usd: 1 },
      { time: at(12, 4, 12), coin: "ETH", usd: -2 },
    ],
    fees: [{ time: at(12, 2, 10), coin: "ETH", usd: 1 }],
  })
  it("buckets by local calendar day and keeps no-event days as real zeros", () => {
    const pts = dailyPoints(h, "All")!
    expect(pts).toHaveLength(10)
    expect(pts[1]).toMatchObject({ day: at(12, 2, 0), funding: 6, fees: 1, net: 5 })
    expect(pts[2]).toMatchObject({ funding: 0, fees: 0, net: 0 })
    expect(pts[3].net).toBe(-2)
    expect(dayLabel(pts[1].day)).toBe("Dec 2")
  })
  it("is unavailable, never a filled series, when the source is unavailable", () => {
    expect(dailyPoints(null, "All")).toBeNull()
    expect(aggregateHistories([hist(), null])).toBeNull()
  })
  it("filters 7D and 30D to the last local days ending on the last day", () => {
    expect(dailyPoints(h, "7D")!.map((p) => dayLabel(p.day))[0]).toBe("Dec 4")
    expect(dailyPoints(h, "7D")).toHaveLength(7)
    const long = hist({ windowStart: at(10, 1, 0) })
    expect(dailyPoints(long, "30D")).toHaveLength(30)
    expect(dailyPoints(long, "All")).toHaveLength(71)
    // A window shorter than the range shows what exists.
    expect(dailyPoints(h, "30D")).toHaveLength(10)
  })
  it("starts All of a young account on its first event day, not a year back", () => {
    const young = hist({ windowStart: rangeStart("All", at(12, 10)), firstDay: at(12, 8, 0), funding: [{ time: at(12, 8), coin: "ETH", usd: 1 }] })
    const pts = dailyPoints(young, "All")!
    expect(pts).toHaveLength(3)
    expect(pts[0]).toMatchObject({ day: at(12, 8, 0), funding: 1 })
  })
  it("follows the range for totals", () => {
    expect(sumPoints(dailyPoints(h, "7D")!)).toEqual({ funding: -2, lending: null, fees: 0 })
    expect(sumPoints(dailyPoints(h, "All")!)).toEqual({ funding: 4, lending: null, fees: 1 })
  })
  it("cumulates the daily net", () => {
    expect(cumulative(dailyPoints(h, "All")!).map((p) => p.value).slice(0, 5)).toEqual([0, 5, 5, 3, 3])
  })
})

describe("weekly grouping", () => {
  it("applies on All beyond 60 days only", () => {
    expect(isWeekly(hist({ windowStart: at(10, 1, 0) }), "All")).toBe(true)
    expect(isWeekly(hist({ windowStart: at(10, 1, 0) }), "30D")).toBe(false)
    expect(isWeekly(hist({ windowStart: at(10, 12, 0) }), "All")).toBe(false)
  })
  it("groups by ISO week starting Monday and sums", () => {
    // Dec 6 2026 is a Sunday, Dec 7 a Monday.
    const h = hist({
      windowStart: at(12, 5, 0),
      lastDay: at(12, 8, 0),
      funding: [
        { time: at(12, 5), coin: "ETH", usd: 1 },
        { time: at(12, 6), coin: "ETH", usd: 2 },
        { time: at(12, 7), coin: "ETH", usd: 4 },
      ],
    })
    const w = groupWeekly(dailyPoints(h, "All")!)
    expect(w.map((p) => [dayLabel(p.day), p.days, p.net])).toEqual([
      ["Nov 30", 2, 3],
      ["Dec 7", 2, 4],
    ])
  })
})

describe("aggregateHistories", () => {
  const a = hist({ funding: [{ time: at(12, 3), coin: "ETH", usd: 1 }], fetchedAt: 5 })
  const b = hist({ funding: [{ time: at(12, 3), coin: "BTC", usd: 10 }], fees: [{ time: at(12, 3), coin: null, usd: 2 }], windowStart: at(12, 3, 0), fetchedAt: 9 })
  it("sums events and intersects the windows", () => {
    const s = aggregateHistories([a, b])!
    expect(s.windowStart).toBe(at(12, 3, 0))
    expect(sumPoints(dailyPoints(s, "All")!)).toEqual({ funding: 11, lending: null, fees: 2 })
    expect(s.fetchedAt).toBe(9)
  })
  it("starts All on the earlier first event day across addresses, with no day before it", () => {
    const early = hist({ firstDay: at(12, 4, 0), funding: [{ time: at(12, 4), coin: "ETH", usd: 1 }] })
    const late = hist({ firstDay: at(12, 7, 0), funding: [{ time: at(12, 7), coin: "ETH", usd: 1 }] })
    for (const order of [[early, late], [late, early]]) {
      const pts = dailyPoints(aggregateHistories(order)!, "All")!
      expect(pts[0].day).toBe(at(12, 4, 0))
      expect(pts).toHaveLength(7)
    }
  })
  it("is null when one is unavailable or when nothing is selected", () => {
    expect(aggregateHistories([a, null])).toBeNull()
    expect(aggregateHistories([])).toBeNull()
  })
})

describe("strategy attribution", () => {
  const h = hist({
    funding: [{ time: at(12, 3), coin: "ETH", usd: 5 }, { time: at(12, 3), coin: "BTC", usd: 100 }],
    fees: [
      { time: at(12, 3), coin: "ETH", usd: 1 },
      { time: at(12, 3), coin: null, usd: 7 },
    ],
  })
  it("counts a coin's funding and fees, and reports fees it cannot attribute", () => {
    expect(strategyComponents(h, "All", "ETH")).toEqual({ funding: 5, lending: null, fees: 1, unattributedFees: 7 })
  })
  it("a coin with no events is a real zero", () => {
    expect(strategyComponents(h, "All", "SOL")).toMatchObject({ funding: 0, fees: 0 })
  })
  it("is all null when history is unavailable", () => {
    expect(strategyComponents(null, "All", "ETH")).toEqual({ funding: null, lending: null, fees: null, unattributedFees: 0 })
  })
})

describe("APR", () => {
  it("annualises net over capital for the number of days", () => {
    expect(apr(10, 10, 1000)).toBeCloseTo(36.5, 6)
    expect(apr(-1, 1, 1000)).toBeCloseTo(-36.5, 6)
  })
  it("is null without capital or days", () => {
    expect(apr(10, 10, null)).toBeNull()
    expect(apr(10, 10, 0)).toBeNull()
    expect(apr(10, 0, 100)).toBeNull()
    expect(apr(null, 10, 100)).toBeNull()
  })
  it("takes capital from the aggregate account value only when positive", () => {
    expect(capitalOf("1000.5")).toBe(1000.5)
    expect(capitalOf("0")).toBeNull()
    expect(capitalOf("-5")).toBeNull()
    expect(capitalOf(null)).toBeNull()
  })
})

describe("yTicks", () => {
  it("returns min, 0 and max across zero", () => {
    expect(yTicks([-4, 2, 8])).toEqual([-4, 0, 8])
  })
  it("returns 0, half and max when all non-negative", () => {
    expect(yTicks([1, 8])).toEqual([0, 4, 8])
  })
  it("returns min, half and 0 when all non-positive", () => {
    expect(yTicks([-8, -1])).toEqual([-8, -4, 0])
  })
  it("handles all zeros", () => {
    expect(yTicks([0, 0])).toEqual([0])
  })
  it("skips a non-zero tick closer to 0 than 15% of the span, and keeps far ones", () => {
    // ONE 30D Daily: +2.00 is 2/17.4 = 11.5% of the span from 0.
    expect(yTicks([-15.4, 2])).toEqual([-15.4, 0])
    expect(yTicks([-8, 2])).toEqual([-8, 0, 2])
    expect(yTicks([0, 8])).toEqual([0, 4, 8])
    expect(yTicks([-8, -1])).toEqual([-8, -4, 0])
  })
  it("skips a non-zero tick that reads the same as the zero label", () => {
    expect(yTicks([-0.001, 100])).toEqual([0, 100])
    expect(yTicks([-100, 0.001], "apr")).toEqual([-100, 0])
    expect(yTicks([-100, 0.001, 0.002], "usd")).toEqual([-100, 0])
  })
  it("keeps the domain on the data min and max (and 0) when a tick is skipped", () => {
    expect(yDomain([-15.4, 2])).toEqual([-15.4, 2])
    expect(yDomain([3, 8])).toEqual([0, 8])
    expect(yDomain([-8, -3])).toEqual([-8, 0])
    expect(yDomain([0, 0])).toEqual([-1, 1])
    // The skipped +2 tick is still inside the domain.
    expect(yTicks([-15.4, 2]).includes(2)).toBe(false)
    expect(yDomain([-15.4, 2])[1]).toBe(2)
  })
})

describe("xTickLabels", () => {
  const labels = Array.from({ length: 30 }, (_, i) => `Dec ${i + 1}`)
  it("keeps the cadence and always includes the last label", () => {
    const three = xTickLabels(labels, 3, 1300)
    expect(three.slice(0, 3)).toEqual(["Dec 1", "Dec 4", "Dec 7"])
    expect(three.slice(-2)).toEqual(["Dec 28", "Dec 30"])
    // 298px plot (390 wide): Dec 29 is the day before the end, so it is dropped rather than overlapping Dec 30.
    expect(xTickLabels(labels, 7, 298)).toEqual(["Dec 1", "Dec 8", "Dec 15", "Dec 22", "Dec 30"])
  })
  it("does not repeat the last label when the cadence already lands on it", () => {
    expect(xTickLabels(labels.slice(0, 29), 7, 298)).toEqual(["Dec 1", "Dec 8", "Dec 15", "Dec 22", "Dec 29"])
    expect(xTickLabels([], 3, 298)).toEqual([])
  })
  it("drops a last cadence tick closer than the min gap, even 2+ days before the end", () => {
    for (const w of [320, 330, 340, 350, 360, 390]) {
      const plot = w - 64 - 28
      const out = xTickLabels(labels, Math.max(7, labelEvery(30, plot)), plot)
      const px = plot / 29
      const idx = out.map((l) => labels.indexOf(l))
      expect(out[out.length - 1]).toBe("Dec 30")
      idx.forEach((i, k) => k > 0 && expect((i - idx[k - 1]) * px).toBeGreaterThanOrEqual(48))
    }
    // 228px plot (320 wide): Dec 28 is 2 days (~16px) before the end, so it is dropped too.
    expect(xTickLabels(labels, 9, 228)).toEqual(["Dec 1", "Dec 10", "Dec 19", "Dec 30"])
  })
})

describe("tickLabel", () => {
  it("labels the zero tick $0 (not $0.00) in dollars, and 0% in APR", () => {
    expect(tickLabel(0, "usd")).toBe("$0")
    expect(tickLabel(0, "apr")).toBe("0%")
  })
  it("keeps cents and a real minus on other ticks, with no plus sign", () => {
    expect(tickLabel(12.5, "usd")).toBe("$12.50")
    expect(tickLabel(-15.4, "usd")).toBe("−$15.40")
    expect(tickLabel(46.96, "apr")).toBe("46.96%")
    expect(tickLabel(-3, "apr")).toBe("−3.00%")
  })
  it("is $0 for a value that rounds to zero", () => {
    expect(tickLabel(0.001, "usd")).toBe("$0")
  })
})

describe("chartData", () => {
  const h = hist({
    funding: [{ time: at(12, 1), coin: "ETH", usd: 10 }, { time: at(12, 2), coin: "ETH", usd: 10 }],
    fees: [{ time: at(12, 2), coin: "ETH", usd: 4 }],
    lastDay: at(12, 2, 0),
  })
  const pts = dailyPoints(h, "All")!
  it("daily in dollars shows fees as a negative part", () => {
    expect(chartData(pts, "daily", "usd", null).map((d) => [d.value, d.funding, d.fees])).toEqual([[10, 10, 0], [6, 10, -4]])
  })
  it("cumulative in dollars is the running total and split", () => {
    expect(chartData(pts, "cumulative", "usd", null).map((d) => [d.value, d.funding, d.fees])).toEqual([[10, 10, 0], [16, 20, -4]])
  })
  it("APR annualises each point over capital with today's capital", () => {
    expect(chartData(pts, "daily", "apr", 1000)[0].value).toBeCloseTo(365, 6)
    expect(chartData(pts, "cumulative", "apr", 1000)[1].value).toBeCloseTo((16 / 1000) * (365 / 2) * 100, 6)
  })
})

describe("historyLimit", () => {
  // A 4-day window, Dec 7 to Dec 10, clipped by the 2000-fill cap.
  const clipped = hist({ windowStart: at(12, 7, 0), lastDay: at(12, 10, 0), truncated: { fills: true, funding: false } })
  it("is the same window for 7D, 30D and All when a clip makes it shorter than the range", () => {
    for (const range of ["7D", "30D", "All"] as const) {
      expect(historyLimit(clipped, range)).toEqual({ from: at(12, 7, 0), to: at(12, 10, 0) })
    }
  })
  it("is null when the window is as long as the range", () => {
    expect(historyLimit(hist({ windowStart: at(12, 4, 0), lastDay: at(12, 10, 0) }), "7D")).toBeNull()
    expect(historyLimit(hist({ windowStart: at(11, 11, 0), lastDay: at(12, 10, 0) }), "30D")).toBeNull()
    // A clipped All that still reaches back 30 days limits All but not 30D or 7D.
    const long = hist({ windowStart: at(11, 11, 0), lastDay: at(12, 10, 0), truncated: { fills: false, funding: true } })
    expect(historyLimit(long, "30D")).toBeNull()
    expect(historyLimit(long, "All")).not.toBeNull()
  })
  it("is null for All of a young account whose history was not clipped", () => {
    const young = hist({ windowStart: rangeStart("All", at(12, 10)), firstDay: at(12, 8, 0), lastDay: at(12, 10, 0) })
    expect(historyLimit(young, "All")).toBeNull()
  })
  it("words the sentence with the same date style as the rest of the Snapshot", () => {
    expect(limitedText({ from: at(12, 1, 0), to: at(12, 4, 0) })).toBe("Showing Dec 1–Dec 4 (limited by available history)")
    expect(limitedText({ from: at(12, 4, 0), to: at(12, 4, 0) })).toBe("Showing Dec 4 (limited by available history)")
  })
})

describe("historyNotes", () => {
  it("says the OLDEST funding days are missing, with the date shown from", () => {
    const h = hist({ windowStart: at(12, 4, 0), truncated: { fills: false, funding: true } })
    expect(historyNotes(h, true)).toEqual([
      "Oldest funding days are missing (page limit). Showing from Dec 4.",
      "The selected range is limited to the history available.",
    ])
  })
  it("keeps the fills note and flags fees paid in another token", () => {
    const h = hist({ windowStart: at(12, 4, 0), truncated: { fills: true, funding: false }, otherTokenFees: true })
    expect(historyNotes(h, true)).toEqual([
      "History starts Dec 4 (fills limit: 25 pages of 2000 fills beyond the last 30 days)",
      "The selected range is limited to the history available.",
      "Some fills paid fees in another token and are not counted.",
    ])
  })
  it("does not talk about a clip that does not limit the selected range", () => {
    const h = hist({ truncated: { fills: true, funding: true }, otherTokenFees: true })
    expect(historyNotes(h, false)).toEqual(["Some fills paid fees in another token and are not counted."])
  })
  it("is empty for a complete history", () => {
    expect(historyNotes(hist(), false)).toEqual([])
  })
})

describe("labelEvery", () => {
  it("keeps labels at least 48px apart and widens the step as the plot narrows", () => {
    expect(labelEvery(30, 1400)).toBe(1)
    expect(labelEvery(30, 560)).toBe(3)
    expect(labelEvery(30, 280)).toBe(5)
    expect(labelEvery(30, 140)).toBe(10)
    expect(labelEvery(1, 300)).toBe(1)
    expect(labelEvery(30, 0)).toBe(1)
  })
})
