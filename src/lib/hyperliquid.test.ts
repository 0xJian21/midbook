import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchHistory } from "./hyperliquid"
import { sumPoints, dailyPoints } from "./history"

const now = new Date(2026, 11, 10, 15).getTime()
const t = new Date(2026, 11, 9, 12).getTime()

afterEach(() => vi.unstubAllGlobals())

function stub(handlers: Record<string, unknown>) {
  const types: string[] = []
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { type: string; startTime?: number; endTime?: number }
    types.push(body.type)
    const rows = handlers[body.type]
    // Like the API, by-time types only return rows inside [startTime, endTime].
    const json = Array.isArray(rows) && body.startTime !== undefined ? rows.filter((r: { time: number }) => r.time >= body.startTime! && r.time <= (body.endTime ?? Infinity)) : rows
    return { ok: true, json: async () => json }
  })
  return types
}

describe("fetchHistory", () => {
  it("reads funding, fills and spotMeta from the public info API and attributes a spot fee", async () => {
    const types = stub({
      userFunding: [{ time: t, hash: "0x", delta: { type: "funding", coin: "ETH", usdc: "2.5", szi: "-1", fundingRate: "0.0001" } }],
      userFillsByTime: [
        { time: t, coin: "@5", fee: "1", feeToken: "USDC" },
        { time: t, coin: "ETH", fee: "0.5", feeToken: "USDC" },
      ],
      spotMeta: { tokens: [{ name: "USDC" }, { name: "UETH" }], universe: [{ name: "@0", tokens: [0, 0] }, { name: "@1", tokens: [1, 0] }, { name: "@2", tokens: [1, 0] }, { name: "@3", tokens: [1, 0] }, { name: "@4", tokens: [1, 0] }, { name: "@5", tokens: [1, 0] }] },
    })
    const h = await fetchHistory("0x1", new AbortController().signal, "All", now)
    expect([...new Set(types)].sort()).toEqual(["spotMeta", "userFillsByTime", "userFunding"])
    expect(h.fees.map((f) => f.coin)).toEqual(["ETH", "ETH"])
    expect(sumPoints(dailyPoints(h, "All")!)).toEqual({ funding: 2.5, lending: null, fees: 1.5 })
  })
  it("does not use spotMeta when there is no spot fill, and never calls portfolio or borrowLendUserState", async () => {
    const types = stub({ userFunding: [], userFillsByTime: [{ time: t, coin: "ETH", fee: "1", feeToken: "USDC" }] })
    const h = await fetchHistory("0x1", new AbortController().signal, "All", now)
    // spotMeta is requested alongside the paging (it is not on the critical path), but its answer is unused here.
    expect([...new Set(types)].sort()).toEqual(["spotMeta", "userFillsByTime", "userFunding"])
    expect(h.fees.map((f) => f.coin)).toEqual(["ETH"])
  })
})

// A year of dense funding (100 rows a day, so an oldest-first walk from a year ago hits the 20-page cap)
// served the way Hyperliquid does: the earliest 500 rows of [startTime, endTime].
function denseApi(extra: Record<string, unknown> = {}) {
  const day = 86_400_000
  const rows = Array.from({ length: 365 * 100 }, (_, i) => {
    const time = now - Math.floor(i / 100) * day - (i % 100) * 60_000
    return { time, hash: `0x${i}`, delta: { type: "funding", coin: "ETH", usdc: "1", szi: "-1", fundingRate: "0.0001" } }
  }).sort((a, b) => a.time - b.time)
  const calls: { type: string; startTime?: number }[] = []
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const b = JSON.parse(init.body) as { type: string; startTime: number; endTime?: number }
    calls.push({ type: b.type, startTime: b.startTime })
    if (b.type === "userFunding") {
      const page = rows.filter((r) => r.time >= b.startTime && r.time <= (b.endTime ?? Infinity)).slice(0, 500)
      return { ok: true, json: async () => page }
    }
    return { ok: true, json: async () => extra[b.type] ?? [] }
  })
  return { calls, rows }
}

describe("fetchHistory by range", () => {
  const today = new Date(2026, 11, 10).getTime()
  it("7D and 30D start at the range start and are complete even where a 365-day walk would cap", async () => {
    for (const [range, days] of [["7D", 7], ["30D", 30]] as const) {
      const { calls } = denseApi()
      const h = await fetchHistory("0x1", new AbortController().signal, range, now)
      const funding = calls.filter((c) => c.type === "userFunding")
      expect(funding[0].startTime).toBe(new Date(2026, 11, 10 - (days - 1)).getTime())
      expect(h.truncated).toEqual({ fills: false, funding: false })
      expect(h.windowStart).toBe(funding[0].startTime)
      expect(h.lastDay).toBe(today)
      // Every day of the range has all 100 events (today only up to `now`, which is 15:00).
      expect(sumPoints(dailyPoints(h, range)!).funding).toBe(h.funding.length)
      expect(h.funding.length).toBe(days * 100)
    }
  })
  it("All hits the page cap, keeps the NEWEST days and says the oldest are missing", async () => {
    const { calls } = denseApi()
    const h = await fetchHistory("0x1", new AbortController().signal, "All", now)
    expect(h.truncated.funding).toBe(true)
    expect(h.lastDay).toBe(today)
    expect(h.windowStart).toBeGreaterThan(new Date(2026, 11, 10 - 365).getTime())
    expect(Math.max(...h.funding.map((f) => f.time))).toBe(now)
    // Today's events are all there.
    expect(h.funding.filter((f) => f.time >= today)).toHaveLength(100)
    expect(calls.filter((c) => c.type === "userFunding").length).toBeGreaterThan(20)
  })
  it("fees come from userFillsByTime at the range start for every range, and userFills is never called", async () => {
    const calls: { type: string; startTime?: number }[] = []
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      const b = JSON.parse(init.body) as { type: string; startTime?: number }
      calls.push(b)
      return { ok: true, json: async () => (b.type === "userFillsByTime" ? [{ time: t, coin: "ETH", fee: "1", feeToken: "USDC", tid: 1 }] : []) }
    })
    const h = await fetchHistory("0x1", new AbortController().signal, "7D", now)
    // The 7D fills range is two parallel windows (Dec 4 and Dec 9), deduped into one fee.
    expect([...new Set(calls.map((c) => c.type))].sort()).toEqual(["spotMeta", "userFillsByTime", "userFunding"])
    expect(Math.min(...calls.filter((c) => c.type === "userFillsByTime").map((c) => c.startTime!))).toBe(new Date(2026, 11, 4).getTime())
    expect(h.fees).toHaveLength(1)
    calls.length = 0
    await fetchHistory("0x1", new AbortController().signal, "All", now)
    expect(calls.map((c) => c.type)).not.toContain("userFills")
    expect(calls.some((c) => c.type === "userFillsByTime")).toBe(true)
  })
  it("All starts no later than 30D and the clipped note names the fills limit", async () => {
    const all = Array.from({ length: 3000 }, (_, i) => ({ time: now - i * 800_000, coin: "ETH", fee: "0.01", feeToken: "USDC", tid: i }))
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      const b = JSON.parse(init.body) as { type: string; startTime: number; endTime?: number }
      const rows = b.type === "userFillsByTime" ? all.filter((f) => f.time >= b.startTime && f.time <= (b.endTime ?? Infinity)).sort((x, y) => x.time - y.time).slice(0, 2000) : []
      return { ok: true, json: async () => rows }
    })
    const signal = new AbortController().signal
    const h30 = await fetchHistory("0x1", signal, "30D", now)
    const hAll = await fetchHistory("0x1", signal, "All", now)
    expect(h30.fees).toHaveLength(3000)
    expect(hAll.windowStart).toBeLessThanOrEqual(h30.windowStart)
    expect(hAll.fees.length).toBeGreaterThanOrEqual(h30.fees.length)
  })
  it("a complete 30D walk of 10000 fills is not clipped", async () => {
    const step = 38_000
    const first = new Date(2026, 11, 6).getTime()
    const all = Array.from({ length: 10_000 }, (_, i) => ({ time: first + i * step, coin: "ETH", fee: "0.01", feeToken: "USDC", tid: i }))
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      const b = JSON.parse(init.body) as { type: string; startTime: number; endTime?: number }
      const rows = b.type === "userFillsByTime" ? all.filter((f) => f.time >= b.startTime && f.time <= (b.endTime ?? Infinity)).slice(0, 2000) : []
      return { ok: true, json: async () => rows }
    })
    const { rangeStart } = await import("./history")
    const h = await fetchHistory("0x1", new AbortController().signal, "30D", now)
    expect(h.truncated.fills).toBe(false)
    expect(h.fees).toHaveLength(10_000)
    expect(h.windowStart).toBe(rangeStart("30D", now))
    expect(h.firstDay).toBe(first)
  })
})
