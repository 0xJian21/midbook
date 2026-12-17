import { describe, expect, it } from "vitest"
import { aggregatePortfolios } from "./aggregate"
import type { PerpPosition, Portfolio } from "./hyperliquid"

const A = "0x" + "a".repeat(40)
const B = "0x" + "b".repeat(40)

const pos = (coin: string, o: Partial<PerpPosition> = {}): PerpPosition => ({
  coin,
  szi: "-1",
  entryPx: "100",
  positionValue: "100",
  unrealizedPnl: "1",
  leverage: { type: "cross", value: 3 },
  liquidationPx: "200",
  cumFunding: { sinceOpen: "-2" },
  ...o,
})

const portfolio = (o: Partial<Portfolio> = {}): Portfolio => ({
  accountValue: "1000",
  totalMarginUsed: "100",
  withdrawable: "50",
  positions: [],
  balances: [],
  markets: {},
  fetchedAt: 1,
  ...o,
})

describe("aggregatePortfolios totals", () => {
  it("sums two addresses", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ accountValue: "1000.5", totalMarginUsed: "100", withdrawable: "50" }) },
      { address: B, portfolio: portfolio({ accountValue: "2000.25", totalMarginUsed: "0.1", withdrawable: "5" }) },
    ])
    expect(r.accountValue).toBe("3000.75")
    expect(r.totalMarginUsed).toBe("100.1")
    expect(r.withdrawable).toBe("55")
    expect(r.contributing).toEqual([A, B])
    expect(r.missing).toEqual([])
    expect(r.complete).toBe(true)
  })

  it("sums decimals exactly", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ accountValue: "0.1" }) },
      { address: B, portfolio: portfolio({ accountValue: "0.2" }) },
    ])
    expect(r.accountValue).toBe("0.3")
  })

  it('treats an API "0" and "0.0" as a real zero', () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ accountValue: "0", totalMarginUsed: "0.0", withdrawable: "0" }) },
      { address: B, portfolio: portfolio({ accountValue: "5", totalMarginUsed: "0.0", withdrawable: "0.0" }) },
    ])
    expect(r.accountValue).toBe("5")
    expect(r.totalMarginUsed).toBe("0")
    expect(r.withdrawable).toBe("0")
  })

  it("a null portfolio makes totals null, not a partial sum", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio() },
      { address: B, portfolio: null },
    ])
    expect(r.accountValue).toBeNull()
    expect(r.totalMarginUsed).toBeNull()
    expect(r.withdrawable).toBeNull()
    expect(r.contributing).toEqual([A])
    expect(r.missing).toEqual([B])
    expect(r.complete).toBe(false)
  })

  it("a null portfolio alone is not zero", () => {
    const r = aggregatePortfolios([{ address: A, portfolio: null }])
    expect(r.accountValue).toBeNull()
    expect(r.missing).toEqual([A])
  })

  it("an unparseable field nulls only that total", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio() },
      { address: B, portfolio: portfolio({ withdrawable: "" }) },
    ])
    expect(r.withdrawable).toBeNull()
    expect(r.accountValue).toBe("2000")
  })

  it("a missing field is not zero", () => {
    const bad = { ...portfolio(), accountValue: undefined } as unknown as Portfolio
    expect(aggregatePortfolios([{ address: A, portfolio: bad }]).accountValue).toBeNull()
  })

  it("empty selected gives null totals and no rows", () => {
    expect(aggregatePortfolios([])).toEqual({
      accountValue: null,
      portfolioMarginRatio: null,
      totalMarginUsed: null,
      withdrawable: null,
      positions: [],
      balances: [],
      markets: {},
      fetchedAt: null,
      contributing: [],
      missing: [],
      complete: false,
    })
  })

  it("fetchedAt is the most recent contributing one, null if none", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ fetchedAt: 5 }) },
      { address: B, portfolio: portfolio({ fetchedAt: 9 }) },
    ])
    expect(r.fetchedAt).toBe(9)
    expect(aggregatePortfolios([{ address: A, portfolio: null }]).fetchedAt).toBeNull()
  })
})

describe("aggregatePortfolios positions", () => {
  const two = (a: Partial<PerpPosition>, b: Partial<PerpPosition>) =>
    aggregatePortfolios([
      { address: A, portfolio: portfolio({ positions: [pos("ETH", a)] }) },
      { address: B, portfolio: portfolio({ positions: [pos("ETH", b)] }) },
    ]).positions

  it("merges same-coin positions and sums size, value, pnl, funding", () => {
    const [p, ...rest] = two(
      { szi: "-1.5", positionValue: "4500", unrealizedPnl: "40.1", cumFunding: { sinceOpen: "-2" } },
      { szi: "-0.5", positionValue: "1500", unrealizedPnl: "-10", cumFunding: { sinceOpen: "-1.5" } },
    )
    expect(rest).toEqual([])
    expect(p.coin).toBe("ETH")
    expect(p.szi).toBe("-2")
    expect(p.positionValue).toBe("6000")
    expect(p.unrealizedPnl).toBe("30.1")
    expect(p.cumFunding).toEqual({ sinceOpen: "-3.5" })
  })

  it("keeps different coins separate", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ positions: [pos("ETH")] }) },
      { address: B, portfolio: portfolio({ positions: [pos("HYPE")] }) },
    ])
    expect(r.positions.map((p) => p.coin)).toEqual(["ETH", "HYPE"])
  })

  it("entry is size-weighted when every leg has one", () => {
    const [p] = two({ szi: "-1", entryPx: "100" }, { szi: "-3", entryPx: "200" })
    expect(Number(p.entryPx)).toBeCloseTo(175)
  })

  it("entry is null if any leg has none", () => {
    expect(two({ entryPx: "100" }, { entryPx: null })[0].entryPx).toBeNull()
  })

  it("entry is null when legs have opposite sides (a net entry would be invented)", () => {
    expect(two({ szi: "1", entryPx: "100" }, { szi: "-3", entryPx: "200" })[0].entryPx).toBeNull()
  })

  it("liquidation price is null on a merged position, even if legs happen to share it", () => {
    expect(two({ liquidationPx: "200" }, { liquidationPx: "200" })[0].liquidationPx).toBeNull()
    expect(two({ liquidationPx: "200" }, { liquidationPx: "300" })[0].liquidationPx).toBeNull()
  })

  it("leverage is kept only when type and value match", () => {
    const same = { type: "cross", value: 3 }
    expect(two({ leverage: same }, { leverage: { ...same } })[0].leverage).toEqual(same)
    expect(two({ leverage: same }, { leverage: { type: "cross", value: 5 } })[0].leverage).toBeNull()
    expect(two({ leverage: same }, { leverage: { type: "isolated", value: 3 } })[0].leverage).toBeNull()
  })

  it("funding since open is omitted if any leg lacks it", () => {
    expect(two({ cumFunding: { sinceOpen: "-2" } }, { cumFunding: undefined })[0].cumFunding).toBeUndefined()
  })

  it("a single leg passes through unchanged", () => {
    const only = pos("ETH")
    const r = aggregatePortfolios([{ address: A, portfolio: portfolio({ positions: [only] }) }])
    expect(r.positions).toEqual([only])
  })

  it("a portfolio with an unparseable position field is reported missing, not summed as 0", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ positions: [pos("ETH")] }) },
      { address: B, portfolio: portfolio({ positions: [pos("ETH", { unrealizedPnl: "abc" })] }) },
    ])
    expect(r.missing).toEqual([B])
    expect(r.positions[0].unrealizedPnl).toBe("1")
    expect(r.accountValue).toBeNull()
  })
})

describe("aggregatePortfolios balances and markets", () => {
  it("merges balances by coin", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ balances: [{ coin: "USDC", total: "5000.5", hold: "0" }] }) },
      {
        address: B,
        portfolio: portfolio({
          balances: [
            { coin: "USDC", total: "1", hold: "0.5" },
            { coin: "HYPE", total: "10", hold: "0" },
          ],
        }),
      },
    ])
    expect(r.balances).toEqual([
      { coin: "USDC", total: "5001.5", hold: "0.5" },
      { coin: "HYPE", total: "10", hold: "0" },
    ])
  })

  it("unions markets", () => {
    const r = aggregatePortfolios([
      { address: A, portfolio: portfolio({ markets: { ETH: { markPx: 3000, funding: 0.1 } } }) },
      { address: B, portfolio: portfolio({ markets: { HYPE: { markPx: 30, funding: 0.2 } } }) },
    ])
    expect(Object.keys(r.markets).sort()).toEqual(["ETH", "HYPE"])
  })
})
