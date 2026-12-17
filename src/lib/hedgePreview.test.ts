import { describe, expect, it } from "vitest"
import { DEMO_PORTFOLIO } from "./demo"
import { cgCheck, clampCoverage, coverageOf, hedgePreview, hedgeWarnings } from "./hedgePreview"
import { itemsOf } from "./portfolioModel"

const items = itemsOf([{ address: "demo", portfolio: DEMO_PORTFOLIO }])
const get = (id: string) => items.find((i) => i.id === id)!
const hype = get("demo:spot:HYPE") // $50,000 spot
const hypeShort = get("demo:perp:HYPE") // $50,000 short
const market = { markPx: 50, funding: 0.00001, szDecimals: 2 }
const run = (o: Partial<Parameters<typeof hedgePreview>[0]> = {}) => hedgePreview({ spot: hype, perp: hypeShort, market, spotMid: 49.95, ...o })

describe("basis", () => {
  it("is perp minus spot in $, bps and %", () => {
    const p = run()
    expect(p.basisUsd).toBeCloseTo(0.05, 6)
    expect(p.basisBps).toBeCloseTo(10.01, 2)
    expect(p.basisPct).toBeCloseTo(0.1001, 4)
    expect(p.spotPxSource).toBe("spot-mid")
  })

  it("is negative when the perp trades below spot", () => {
    expect(run({ spotMid: 50.5 }).basisUsd).toBeCloseTo(-0.5, 6)
    expect(run({ spotMid: 50.5 }).basisBps!).toBeLessThan(0)
  })

  it("is null without a spot mid, and the price falls back to the mark", () => {
    const p = run({ spotMid: null })
    expect([p.basisUsd, p.basisBps, p.basisPct]).toEqual([null, null, null])
    expect(p.spotPxSource).toBe("mark")
    expect(p.spotPx).toBe(50)
  })

  it("flags an absurd basis as a mismatch and shows no figure", () => {
    const p = run({ spotMid: 0.05101, market: { ...market, markPx: 65.47 } })
    expect(p.basisMismatch).toBe(true)
    expect([p.basisUsd, p.basisBps, p.basisPct]).toEqual([null, null, null])
  })

  it("leaves a normal basis alone", () => {
    expect(run({ spotMid: 49.95 }).basisMismatch).toBe(false)
    expect(run({ spotMid: 49.95 }).basisBps).not.toBeNull()
  })

  it("is null across two assets", () => {
    expect(run({ perp: get("demo:perp:ETH"), market: DEMO_PORTFOLIO.markets.ETH }).basisUsd).toBeNull()
  })
})

describe("funding", () => {
  it("annualises the hourly rate", () => {
    const p = run()
    expect(p.fundingHourlyPct).toBeCloseTo(0.001, 8)
    expect(p.fundingAprPct).toBeCloseTo(0.00001 * 24 * 365 * 100, 8)
  })

  it("a short receives positive funding and pays negative; a long is the reverse", () => {
    expect(run().hedgeSideReceives).toBe(true)
    expect(run({ market: { ...market, funding: -0.00001 } }).hedgeSideReceives).toBe(false)
    const long = { ...hypeShort, side: "long" as const }
    expect(run({ perp: long }).hedgeSideReceives).toBe(false)
    expect(run({ perp: long, market: { ...market, funding: -0.00001 } }).hedgeSideReceives).toBe(true)
  })
})

describe("coverage and size", () => {
  const flat = { ...hypeShort, valueUsd: 0 } // nothing hedged yet
  it.each([
    [50, 25_000],
    [75, 37_500],
    [100, 50_000],
    [120, 60_000],
  ])("at %i%% the short grows to $%i with net delta and coverage to match", (pct, short) => {
    const p = run({ perp: flat, coveragePct: pct })
    expect(p.targetShortUsd).toBe(short)
    expect(p.addShortUsd).toBe(short)
    expect(p.resultingNetDeltaUsd).toBe(50_000 - short)
    expect(p.coverageNowPct).toBe(0)
    expect(p.coverageAfterPct).toBe(pct)
  })

  it("reports net delta and drift before and after the proposed short", () => {
    const half = { ...hypeShort, valueUsd: 35_000 }
    const p = run({ perp: half })
    expect([p.netDeltaNowUsd, p.resultingNetDeltaUsd]).toEqual([15_000, 0])
    expect([p.driftNowPct, p.driftAfterPct]).toEqual([30, 0])
    // Already hedged: nothing changes.
    expect(run().netDeltaNowUsd).toBe(0)
    expect(run().driftAfterPct).toBe(0)
  })

  it("only adds the gap to the existing short", () => {
    const p = run({ coveragePct: 120 })
    expect(p.coverageNowPct).toBe(100)
    expect(p.addShortUsd).toBe(10_000)
    expect(p.resultingNetDeltaUsd).toBe(-10_000)
    expect(p.coverageAfterPct).toBe(120)
    expect(run({ coveragePct: 50 }).addShortUsd).toBe(0)
  })

  it("has no coverage when the spot is worth nothing", () => {
    const empty = { ...hype, valueUsd: 0 }
    const p = run({ spot: empty })
    expect([p.coverageNowPct, p.coverageAfterPct]).toEqual([null, null])
    expect(coverageOf({ ...hype, valueUsd: null }, hypeShort)).toBeNull()
  })

  it("rounds the size down to the market's decimals, never up", () => {
    const p = run({ perp: { ...hypeShort, valueUsd: 0 }, market: { markPx: 3, funding: 0, szDecimals: 1 }, coveragePct: 100 })
    expect(p.addShortCoins).toBe(16666.6)
    expect(run({ perp: { ...hypeShort, valueUsd: 0 }, market: { ...market, szDecimals: 0, markPx: 30_000 } }).addShortCoins).toBe(1)
  })

  it("clamps the target to 0-150", () => {
    expect([clampCoverage(-5), clampCoverage(200), clampCoverage(33.4), clampCoverage(NaN)]).toEqual([0, 150, 33, 100])
  })
})

describe("carry", () => {
  it("a short earns positive funding", () => {
    const p = run()
    expect(p.carryPerYearUsd).toBeCloseTo(50_000 * 0.00001 * 8760, 6)
    expect(p.carryPerDayUsd).toBeCloseTo(p.carryPerYearUsd / 365, 8)
  })

  it("pays when funding is negative", () => {
    expect(run({ market: { ...market, funding: -0.00001 } }).carryPerYearUsd).toBeLessThan(0)
  })

  it("a long perp costs funding and adds exposure instead of a short", () => {
    const p = run({ perp: { ...hypeShort, side: "long" } })
    expect(p.carryPerYearUsd).toBeLessThan(0)
    expect(p.addShortUsd).toBe(0)
    expect(p.resultingNetDeltaUsd).toBe(100_000)
  })
})

describe("flags and warnings", () => {
  const ctx = (p: ReturnType<typeof run>, o: Partial<Parameters<typeof hedgeWarnings>[1]> = {}) => hedgeWarnings(p, { spot: hype, perp: hypeShort, coveragePct: 100, liqDistancePct: null, ...o })

  it("a clean same-asset short has no warnings", () => {
    const p = run()
    expect([p.crossAsset, p.addsExposure]).toEqual([false, false])
    expect(ctx(p)).toEqual([])
  })

  it("flags a proxy hedge", () => {
    const eth = get("demo:perp:ETH")
    const p = run({ perp: eth, market: DEMO_PORTFOLIO.markets.ETH })
    expect(p.crossAsset).toBe(true)
    expect(ctx(p, { perp: eth })).toEqual(["Proxy hedge: HYPE spot hedged with ETH perp. Prices can diverge."])
  })

  it("flags a long perp, small sizes, over-hedging and a near liquidation", () => {
    const long = { ...hypeShort, side: "long" as const }
    expect(run({ perp: long }).addsExposure).toBe(true)
    expect(ctx(run({ perp: long }), { perp: long })[0]).toMatch(/adds to your exposure/)
    const small = { ...hypeShort, valueUsd: 40 }
    expect(ctx(run({ perp: small }), { perp: small })).toEqual(["Small size: fills and funding may be noisy."])
    expect(ctx(run({ coveragePct: 120 }), { coveragePct: 120 })).toEqual(["Over-hedged: net short exposure."])
    expect(ctx(run(), { liqDistancePct: 10 })).toEqual(["The HYPE perp is 10.0% from liquidation."])
  })
})

describe("cgCheck", () => {
  const px = { spotPx: 49.95, perpMarkPx: 50 }
  it("gives the spot and perp gaps in bps of the CoinGecko price", () => {
    const c = cgCheck(px, 50)
    expect(c.spotBps).toBeCloseTo(-10, 6)
    expect(c.perpBps).toBeCloseTo(0, 6)
    expect(c.checkPrice).toBe(false)
  })
  it("flags Check price only beyond 100 bps of spot", () => {
    expect(cgCheck({ spotPx: 50.5, perpMarkPx: 50 }, 50).checkPrice).toBe(false)
    expect(cgCheck({ spotPx: 50.51, perpMarkPx: 50 }, 50).checkPrice).toBe(true)
    expect(cgCheck({ spotPx: 49.49, perpMarkPx: 50 }, 50).checkPrice).toBe(true)
    expect(cgCheck({ spotPx: 50, perpMarkPx: 50.6 }, 50).checkPrice).toBe(false)
  })
  it("has no gaps and no flag without a usable CoinGecko price or spot price", () => {
    for (const bad of [null, 0, -1, NaN, Infinity]) expect(cgCheck(px, bad)).toEqual({ spotBps: null, perpBps: null, checkPrice: false })
    expect(cgCheck({ spotPx: null, perpMarkPx: 50 }, 50)).toMatchObject({ spotBps: null, checkPrice: false })
  })
})
