import { describe, expect, it } from "vitest"
import {
  addDays,
  aggregateHistories,
  apr,
  buildHistory,
  capitalOf,
  chartData,
  collectFunding,
  cumulative,
  dailyPoints,
  dayLabel,
  dayStart,
  groupWeekly,
  isWeekly,
  netLabel,
  netPnl,
  strategyComponents,
  sumPoints,
  yTicks,
  type History,
} from "./history"

// Local-time construction, so these tests hold in any timezone.
const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime()

const hist = (o: Partial<History> = {}): History => ({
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
    expect(netLabel()).toBe("NET PNL · funding − fees")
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
    const h = buildHistory({ funding: [], fills, fundingCapped: false, spotBase: {} }, now)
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
    const h = buildHistory({ funding: [{ time: at(12, 2), coin: "ETH", usdc: "9" }], fills, fundingCapped: false, spotBase: {} }, now)
    expect(h.truncated.fills).toBe(true)
    expect(h.windowStart).toBe(at(12, 6, 0))
    // Funding older than the window is dropped too, so both sources cover the same days.
    expect(h.funding).toEqual([])
  })
  it("does not clamp below 2000 fills", () => {
    const h = buildHistory({ funding: [], fills: [{ time: at(12, 5), coin: "ETH", fee: "1", feeToken: "USDC" }], fundingCapped: false, spotBase: {} }, now)
    expect(h.truncated.fills).toBe(false)
    expect(h.windowStart).toBe(dayStart(addDays(dayStart(now), -365)))
    // All starts at the first event, not a year back.
    expect(h.firstDay).toBe(at(12, 5, 0))
    expect(dailyPoints(h, "All")).toHaveLength(6)
  })
  it("ends the window before the last funding day when the page cap was hit", () => {
    const h = buildHistory({ funding: [{ time: at(12, 7, 9), coin: "ETH", usdc: "1" }], fills: [], fundingCapped: true, spotBase: {} }, now)
    expect(h.truncated.funding).toBe(true)
    expect(h.lastDay).toBe(at(12, 6, 0))
    expect(h.funding).toEqual([])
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
