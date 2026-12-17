import { describe, expect, it } from "vitest"
import { aggregatePortfolios } from "./aggregate"
import { DEMO_PORTFOLIO } from "./demo"
import type { HedgeGroup } from "./hedge"
import type { History } from "./history"
import type { PerpPosition, Portfolio } from "./hyperliquid"
import type { PredictionPosition } from "./predictions"
import {
  applyRowFilters,
  breakdownOf,
  byVenue,
  coverageByAsset,
  DEFAULT_FILTERS,
  groupStatus,
  legsText,
  rowsOf,
  sortRows,
  summaryOf,
  type PortfolioRow,
  type RowFilters,
} from "./portfolioRows"

const perp = (coin: string, szi: string, positionValue: string, extra: Partial<PerpPosition> = {}): PerpPosition => ({
  coin,
  szi,
  entryPx: "10",
  positionValue,
  unrealizedPnl: "0",
  leverage: { type: "cross", value: 3 },
  liquidationPx: null,
  ...extra,
})
const portfolio = (p: Partial<Portfolio>): Portfolio => ({
  accountValue: "1000",
  totalMarginUsed: "100",
  withdrawable: "500",
  positions: [],
  balances: [],
  markets: {},
  fetchedAt: 1,
  ...p,
})
const one = (address: string, p: Portfolio) => [{ address, portfolio: p }]
const prediction = (over: Partial<PredictionPosition> = {}): PredictionPosition => ({
  id: "0xA:poly:1",
  address: "0xA",
  title: "Will SOL dip?",
  outcome: "Yes",
  shares: 100,
  avgPrice: 0.3,
  price: 0.4,
  valueUsd: 40,
  pnlUsd: 10,
  icon: null,
  url: null,
  endDate: null,
  ...over,
})
const view = (list: { address: string; portfolio: Portfolio | null }[]) => aggregatePortfolios(list)
const row = (id: string): PortfolioRow => {
  const r = rows.find((x) => x.id === id)
  if (!r) throw new Error(`no row ${id}`)
  return r
}

const demoList = one("demo", DEMO_PORTFOLIO)
const rows = rowsOf(demoList, [])

describe("rowsOf", () => {
  it("builds one row per position with the right kind and signed delta", () => {
    expect(rows).toHaveLength(6)
    expect(row("demo:perp:HYPE")).toMatchObject({ kind: "short", venue: "Hyperliquid", valueUsd: 50000, deltaUsd: -50000, size: 1000 })
    expect(row("demo:spot:UETH")).toMatchObject({ kind: "spot", coin: "ETH", valueUsd: 30000, deltaUsd: 30000, markPx: 3000 })
  })
  it("pays a long and earns a short at the market funding rate", () => {
    const p = portfolio({
      positions: [perp("ETH", "-1", "3000"), perp("SOL", "2", "200")],
      markets: { ETH: { markPx: 3000, funding: 0.00001 }, SOL: { markPx: 100, funding: 0.00002 } },
    })
    const [eth, sol] = rowsOf(one("0xA", p), [])
    expect(eth.carryPerDayUsd).toBeCloseTo(3000 * 0.00001 * 24, 9)
    expect(sol.carryPerDayUsd).toBeCloseTo(-200 * 0.00002 * 24, 9)
    expect(sol.kind).toBe("long")
    expect(sol.deltaUsd).toBe(200)
    expect(eth.fundingHourlyPct).toBeCloseTo(0.001, 9)
    expect(eth.fundingAnnualPct).toBeCloseTo(8.76, 9)
  })
  it("turns a stablecoin balance into cash with no exposure", () => {
    const p = portfolio({ balances: [{ coin: "USDC", total: "250", hold: "0" }] })
    expect(rowsOf(one("0xA", p), [])[0]).toMatchObject({ kind: "cash", valueUsd: 250, deltaUsd: 0, markPx: null })
  })
  it("keeps wallets apart instead of merging them", () => {
    const p = portfolio({ positions: [perp("ETH", "-1", "3000")], markets: { ETH: { markPx: 3000, funding: 0 } } })
    const out = rowsOf([...one("0xA", p), ...one("0xB", p)], [])
    expect(out.map((r) => r.id)).toEqual(["0xA:perp:ETH", "0xB:perp:ETH"])
  })
  it("leaves an unpriced spot balance unpriced and small, and skips borrowed balances", () => {
    const p = portfolio({
      balances: [
        { coin: "FOO", total: "5", hold: "0" },
        { coin: "USDC", total: "-20", hold: "0" },
      ],
    })
    const out = rowsOf(one("0xA", p), [])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ kind: "spot", valueUsd: null, deltaUsd: null, small: true })
  })
  it("passes liquidation distance through, and an account-wide liq price shows as an absurd distance", () => {
    const p = portfolio({
      positions: [perp("SOL", "-1", "100", { liquidationPx: "110" }), perp("ETH", "-1", "3000", { liquidationPx: "90000" }), perp("BTC", "-1", "9", { liquidationPx: null })],
      markets: { SOL: { markPx: 100, funding: 0 }, ETH: { markPx: 3000, funding: 0 }, BTC: { markPx: 9, funding: 0 } },
    })
    const [sol, eth, btc] = rowsOf(one("0xA", p), [])
    expect(sol.liqPx).toBe(110)
    expect(sol.liqDistancePct).toBeCloseTo(10, 9)
    expect(eth.liqDistancePct).toBeCloseTo(2900, 9)
    expect(btc.liqPx).toBeNull()
    expect(btc.liqDistancePct).toBeNull()
  })
  it("funding since open is received when HL reports it negative", () => {
    const p = portfolio({ positions: [perp("ETH", "-1", "3000", { cumFunding: { sinceOpen: "-8.25" } })], markets: { ETH: { markPx: 3000, funding: 0 } } })
    expect(rowsOf(one("0xA", p), [])[0].fundingSinceOpenUsd).toBe(8.25)
  })
  it("adds predictions as rows with no directional exposure", () => {
    const out = rowsOf([], [prediction()])
    expect(out).toEqual([expect.objectContaining({ kind: "prediction", venue: "Polymarket", coin: "Yes", label: "Will SOL dip?", valueUsd: 40, deltaUsd: 0, unrealizedPnlUsd: 10, small: false })])
  })
})

describe("hedged", () => {
  it("marks the spot and the short perp of a hedge group", () => {
    expect(["demo:spot:HYPE", "demo:perp:HYPE", "demo:spot:USOL", "demo:perp:SOL"].map((id) => row(id).hedged)).toEqual([true, true, true, true])
    expect(row("demo:perp:HYPE").driftPct).toBeCloseTo(0, 9)
    expect(row("demo:spot:UETH").driftPct).toBeCloseTo(((30000 - 21000) / 30000) * 100, 9)
  })
  it("does not count a dust spot balance against a large short", () => {
    const p = portfolio({
      positions: [perp("ETH", "-10", "30000")],
      balances: [{ coin: "UETH", total: "0.0001", hold: "0" }],
      markets: { ETH: { markPx: 3000, funding: 0 } },
    })
    expect(rowsOf(one("0xA", p), []).map((r) => r.hedged)).toEqual([false, false])
  })
  it("does not hedge a long perp or a spot with no perp", () => {
    const p = portfolio({
      positions: [perp("ETH", "1", "3000")],
      balances: [{ coin: "HYPE", total: "10", hold: "0" }],
      markets: { ETH: { markPx: 3000, funding: 0 }, HYPE: { markPx: 30, funding: 0 } },
    })
    expect(rowsOf(one("0xA", p), []).map((r) => r.hedged)).toEqual([false, false])
  })
  it("honours a stored link between a spot and a perp, and ignores one whose position is gone", () => {
    const p = portfolio({
      positions: [perp("SOL", "-1", "100")],
      balances: [{ coin: "HYPE", total: "1", hold: "0" }],
      markets: { SOL: { markPx: 100, funding: 0 }, HYPE: { markPx: 30, funding: 0 } },
    })
    const links = [{ spotId: "0xA:spot:HYPE", perpId: "0xA:perp:SOL" }]
    expect(rowsOf(one("0xA", p), [], links).map((r) => r.hedged)).toEqual([true, true])
    expect(rowsOf(one("0xA", p), [], [{ spotId: "0xA:spot:HYPE", perpId: "0xA:perp:GONE" }]).map((r) => r.hedged)).toEqual([false, false])
  })
})

describe("summaryOf", () => {
  const demoView = view(demoList)
  const s = summaryOf(rows, demoView, null)
  it("adds perp equity, spot and predictions into net worth", () => {
    expect(s.netWorthUsd).toBe(190300)
    expect(summaryOf(rowsOf(demoList, [prediction()]), demoView, null).netWorthUsd).toBe(190340)
  })
  it("splits spot from perp notional", () => {
    expect([s.spotNotionalUsd, s.perpNotionalUsd]).toEqual([90300, 81000])
  })
  it("nets the delta in dollars and as a share of gross exposure", () => {
    expect(s.netDeltaUsd).toBe(9300)
    expect(s.netDeltaPct).toBeCloseTo((9300 / 171300) * 100, 9)
  })
  it("sums unrealized PnL and states it against perp notional", () => {
    const p = portfolio({
      positions: [perp("ETH", "-1", "3000", { unrealizedPnl: "30" }), perp("SOL", "1", "1000", { unrealizedPnl: "-10" })],
      markets: { ETH: { markPx: 3000, funding: 0 }, SOL: { markPx: 100, funding: 0 } },
    })
    const out = summaryOf(rowsOf(one("0xA", p), []), view(one("0xA", p)), null)
    expect(out.unrealizedPnlUsd).toBe(20)
    expect(out.unrealizedPnlPct).toBeCloseTo(0.5, 9)
  })
  it("states the funding run-rate per day and as an APR on net worth", () => {
    expect(s.carryPerDayUsd).toBeCloseTo(81000 * 0.00001 * 24, 9)
    expect(s.carryAprPct).toBeCloseTo(((81000 * 0.00001 * 24 * 365) / 190300) * 100, 9)
  })
  it("adds up funding received in the last 24 hours, and is null without history", () => {
    const now = 10 * 24 * 3600 * 1000
    const history = { funding: [{ time: now - 1000, coin: "ETH", usd: 2 }, { time: now - 25 * 3600 * 1000, coin: "ETH", usd: 5 }, { time: now - 3600 * 1000, coin: "SOL", usd: -0.5 }] } as History
    expect(summaryOf(rows, demoView, history, now).funding24hUsd).toBe(1.5)
    expect(s.funding24hUsd).toBeNull()
  })
  it("reads margin used, health and tone", () => {
    expect(s).toMatchObject({ marginUsedUsd: 20000, accountValueUsd: 100000, withdrawableUsd: 5000, marginUsedPct: 20, marginHealthPct: 80, marginTone: "healthy" })
    const tone = (used: string) => {
      const p = portfolio({ accountValue: "100", totalMarginUsed: used })
      return summaryOf([], view(one("0xA", p)), null).marginTone
    }
    expect([tone("49"), tone("50"), tone("80"), tone("81")]).toEqual(["healthy", "drifting", "drifting", "breached"])
    expect(summaryOf([], view(one("0xA", portfolio({ accountValue: "100", totalMarginUsed: "300" }))), null).marginHealthPct).toBe(0)
  })
  it("reads a portfolio-margin account from its ratio, not margin used over the perp account value", () => {
    const pm = portfolio({ accountValue: "171000", totalMarginUsed: "171400", portfolioMarginRatio: 0.0666 })
    const out = summaryOf([], view(one("0xA", pm)), null)
    expect(out.portfolioMargin).toBe(true)
    expect(out.marginUsedPct).toBeCloseTo(6.66, 9)
    expect(out.marginTone).toBe("healthy")
    expect(s.portfolioMargin).toBe(false)
    const risky = portfolio({ portfolioMarginRatio: 0.96 })
    expect(summaryOf([], view(one("0xA", risky)), null).marginTone).toBe("breached")
  })
  it("keeps the old margin figure unless every wallet is on portfolio margin", () => {
    const pm = portfolio({ accountValue: "100", totalMarginUsed: "99", portfolioMarginRatio: 0.05 })
    const mixed = summaryOf([], view([...one("0xA", pm), ...one("0xB", portfolio({ accountValue: "100", totalMarginUsed: "99" }))]), null)
    expect(mixed).toMatchObject({ portfolioMargin: false, marginTone: "breached" })
  })
  it("is all null while a ticked wallet is missing", () => {
    const partial = view([...demoList, { address: "0xB", portfolio: null }])
    const out = summaryOf(rows, partial, null)
    expect(Object.values(out).filter((v) => v !== null && v !== false)).toEqual([0])
  })
  it("is null on a wallet with no account figures", () => {
    expect(summaryOf([], view([]), null).netWorthUsd).toBeNull()
  })
  it("has no net worth when a spot balance is unpriced, and counts it", () => {
    const p = portfolio({ balances: [{ coin: "FOO", total: "5", hold: "0" }] })
    const out = summaryOf(rowsOf(one("0xA", p), []), view(one("0xA", p)), null)
    expect(out.netWorthUsd).toBeNull()
    expect(out.carryAprPct).toBeNull()
    expect(out.unpricedCount).toBe(1)
    expect(out.spotNotionalUsd).toBe(0)
  })
  it("has no PnL percentage or delta share without any notional", () => {
    const out = summaryOf([], view(one("0xA", portfolio({}))), null)
    expect([out.unrealizedPnlPct, out.netDeltaPct]).toEqual([null, null])
  })
  it("has no run-rate when a perp has no market rate", () => {
    const p = portfolio({ positions: [perp("ETH", "-1", "3000")] })
    expect(summaryOf(rowsOf(one("0xA", p), []), view(one("0xA", p)), null).carryPerDayUsd).toBeNull()
  })
})

describe("coverageByAsset", () => {
  const cov = coverageByAsset(rows)
  it("is the short perp notional over spot plus long perp", () => {
    expect(cov.get("HYPE")).toEqual({ coveragePct: 100, netDeltaUsd: 0 })
    expect(cov.get("ETH")?.coveragePct).toBeCloseTo(70, 9)
    expect(cov.get("ETH")?.netDeltaUsd).toBeCloseTo(9000, 9)
  })
  it("counts a long perp as long exposure", () => {
    const p = portfolio({ positions: [perp("ETH", "1", "1000"), perp("SOL", "-1", "500")], markets: { ETH: { markPx: 1000, funding: 0 }, SOL: { markPx: 500, funding: 0 } } })
    expect(coverageByAsset(rowsOf(one("0xA", p), [])).get("ETH")).toEqual({ coveragePct: 0, netDeltaUsd: 1000 })
  })
  it("is null with no long exposure", () => {
    const p = portfolio({ positions: [perp("SOL", "-1", "500")], markets: { SOL: { markPx: 500, funding: 0 } } })
    expect(coverageByAsset(rowsOf(one("0xA", p), [])).get("SOL")).toEqual({ coveragePct: null, netDeltaUsd: -500 })
  })
})

describe("applyRowFilters", () => {
  const withPred = rowsOf(demoList, [prediction({ address: "demo", id: "demo:poly:1" })])
  const f = (over: Partial<RowFilters>): RowFilters => ({ ...DEFAULT_FILTERS, ...over })
  const ids = (xs: PortfolioRow[]) => xs.map((r) => r.id)
  it("shows everything by default", () => {
    expect(applyRowFilters(withPred, f({}))).toHaveLength(7)
  })
  it("filters by venue", () => {
    expect(ids(applyRowFilters(withPred, f({ venues: ["Polymarket"] })))).toEqual(["demo:poly:1"])
    expect(applyRowFilters(withPred, f({ venues: ["Hyperliquid"] }))).toHaveLength(6)
    expect(applyRowFilters(withPred, f({ venues: ["Hyperliquid", "Polymarket"] }))).toHaveLength(7)
  })
  it("searches coin and market title, ignoring case", () => {
    expect(ids(applyRowFilters(withPred, f({ query: "hyp" })))).toEqual(["demo:perp:HYPE", "demo:spot:HYPE"])
    expect(ids(applyRowFilters(withPred, f({ query: " dip" })))).toEqual(["demo:poly:1"])
  })
  it("filters by type", () => {
    expect(applyRowFilters(withPred, f({ type: "spot" })).map((r) => r.kind)).toEqual(["spot", "spot", "spot"])
    expect(applyRowFilters(withPred, f({ type: "short" }))).toHaveLength(3)
    expect(applyRowFilters(withPred, f({ type: "long" }))).toHaveLength(0)
    expect(applyRowFilters(withPred, f({ type: "hedged" }))).toHaveLength(6)
  })
  it("hides small rows unless asked", () => {
    const dust = rowsOf(one("0xA", portfolio({ balances: [{ coin: "USDC", total: "0.5", hold: "0" }, { coin: "USDC", total: "5", hold: "0" }] })), [])
    expect(applyRowFilters(dust, f({}))).toHaveLength(1)
    expect(applyRowFilters(dust, f({ showSmall: true }))).toHaveLength(2)
  })
})

describe("sortRows", () => {
  const mk = (id: string, over: Partial<PortfolioRow>): PortfolioRow => ({ ...rows[0], id, ...over })
  const ids = (xs: PortfolioRow[]) => xs.map((r) => r.id)
  const list = [
    mk("a", { valueUsd: 10, unrealizedPnlUsd: -50, fundingAnnualPct: 5, deltaUsd: -300 }),
    mk("none", { valueUsd: null, unrealizedPnlUsd: null, fundingAnnualPct: null, deltaUsd: null }),
    mk("b", { valueUsd: 30, unrealizedPnlUsd: 20, fundingAnnualPct: -2, deltaUsd: 100 }),
  ]
  it("puts the largest first and the unpriced last for every key", () => {
    expect(ids(sortRows(list, "notional"))).toEqual(["b", "a", "none"])
    expect(ids(sortRows(list, "funding"))).toEqual(["a", "b", "none"])
  })
  it("sorts PnL and delta by absolute size", () => {
    expect(ids(sortRows(list, "pnl"))).toEqual(["a", "b", "none"])
    expect(ids(sortRows(list, "delta"))).toEqual(["a", "b", "none"])
  })
  it("does not change the list it was given", () => {
    sortRows(list, "notional")
    expect(ids(list)).toEqual(["a", "none", "b"])
  })
})

describe("byVenue and breakdownOf", () => {
  it("subtotals each venue that has rows", () => {
    const groups = byVenue(rowsOf(demoList, [prediction({ address: "demo", id: "demo:poly:1" })]))
    expect(groups.map((g) => [g.venue, g.rows.length, g.notionalUsd])).toEqual([["Hyperliquid", 6, 171300], ["Polymarket", 1, 40]])
    expect(groups[0].carryPerDayUsd).toBeCloseTo(19.44, 9)
    expect(groups[1].pnlUsd).toBe(10)
    expect(groups[1].carryPerDayUsd).toBeNull()
  })
  it("sums PnL and carry per asset, perps only", () => {
    const p = portfolio({
      positions: [perp("ETH", "-1", "3000", { unrealizedPnl: "30" }), perp("SOL", "-1", "100", { unrealizedPnl: "-50" })],
      balances: [{ coin: "UETH", total: "1", hold: "0" }],
      markets: { ETH: { markPx: 3000, funding: 0.00001 }, SOL: { markPx: 100, funding: 0 } },
    })
    const bars = breakdownOf(rowsOf(one("0xA", p), []), "asset")
    expect(bars.map((b) => [b.key, b.pnlUsd])).toEqual([["SOL", -50], ["ETH", 30]])
    expect(breakdownOf(rowsOf(one("0xA", p), []), "venue")).toEqual([{ key: "Hyperliquid", pnlUsd: -20, carryPerDayUsd: expect.closeTo(0.72, 9) }])
  })
})

const g = (o: Partial<HedgeGroup>): HedgeGroup => ({
  underlying: "ETH",
  hedged: true,
  mark: 3000,
  spotNotional: 3000,
  perpShortNotional: 3000,
  drift: 0,
  fundingHourlyPct: null,
  fundingAnnualPct: null,
  fundingReceivedUsd: null,
  liqDistance: 50,
  ...o,
})

describe("groupStatus", () => {
  it("healthy when neither alert fires", () => {
    expect(groupStatus(g({}))?.status).toBe("healthy")
  })
  it("drifting on a drift alert", () => {
    expect(groupStatus(g({ drift: 30 }))?.status).toBe("drifting")
    expect(groupStatus(g({ drift: -3 }))?.status).toBe("drifting")
  })
  it("breached on a liq-distance alert, and it wins over drift", () => {
    expect(groupStatus(g({ liqDistance: 10 }))?.status).toBe("breached")
    expect(groupStatus(g({ liqDistance: 10, drift: 30 }))?.status).toBe("breached")
  })
  it("explains the status in one reason line", () => {
    expect(groupStatus(g({ drift: 30, liqDistance: 10 }))?.reason).toBe("Near liquidation · 10% away")
    expect(groupStatus(g({ drift: 30 }))?.reason).toBe("30% under-hedged vs 2% threshold")
    expect(groupStatus(g({ drift: -5 }))?.reason).toBe("5% over-hedged vs 2% threshold")
    expect(groupStatus(g({}))?.reason).toBe("Within 2% drift threshold")
  })
  it("a hedge with an unknown liq distance is judged on drift", () => {
    expect(groupStatus(g({ liqDistance: null }))?.status).toBe("healthy")
    expect(groupStatus(g({ liqDistance: null, drift: 30 }))?.status).toBe("drifting")
  })
  it("null when neither drift nor liq distance can be computed", () => {
    expect(groupStatus(g({ drift: null, liqDistance: null, hedged: false }))).toBeNull()
  })
})

describe("legsText", () => {
  const spot = { coin: "UETH", total: "1", hold: "0" }
  const perp = (szi: string) => ({ coin: "ETH", szi, entryPx: null, positionValue: "1", unrealizedPnl: "0", leverage: null, liquidationPx: null })
  it("names each leg", () => {
    expect(legsText(g({ spot, perp: perp("-1") }))).toBe("long spot + short perp")
    expect(legsText(g({ perp: perp("2") }))).toBe("long perp")
    expect(legsText(g({ perp: perp("-2") }))).toBe("short perp")
    expect(legsText(g({ spot }))).toBe("long spot")
  })
})
