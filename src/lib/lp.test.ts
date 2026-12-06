import { describe, expect, it } from "vitest"
import { ilVsHodl, orient, perpFor, rangeMid, type LpPosition } from "./lp"
import { loop } from "./marginLoop"

// A live USDC/WETH 0.05% position read from Ethereum (token0 USDC, token1 WETH).
const LIVE: LpPosition = {
  tokenId: "1417468",
  token0: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", symbol: "USDC", decimals: 6 },
  token1: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", symbol: "WETH", decimals: 18 },
  fee: 500,
  tickLower: 203450,
  tickUpper: 204560,
  tick: 203986,
  price: 0.0007220900808197052,
  priceLower: 0.0006843519005711038,
  priceUpper: 0.0007646870844521293,
  liquidity: "7177053266923356",
  amount0: 7545.6088704226595,
  amount1: 5.107287562986523,
  fees0: 1.93765,
  fees1: 0.001350018859172767,
}

describe("LP positions", () => {
  it("orients a USDC/WETH position to dollars per ETH, with its delta and value", () => {
    const o = orient(LIVE)!
    expect(o.volatile).toBe("WETH")
    expect(o.price).toBeCloseTo(1384.87, 1)
    expect(o.lower).toBeCloseTo(1307.7, 0)
    expect(o.upper).toBeCloseTo(1461.24, 0)
    expect(o.inRange).toBe(true)
    expect(o.delta).toBeCloseTo(5.107, 3)
    expect(o.valueUsd).toBeCloseTo(7545.6 + 5.1073 * 1384.87, 0)
    expect(o.feesUsd).toBeCloseTo(1.94 + 0.00135 * 1384.87, 1)
    expect(perpFor(o.volatile)).toBe("ETH")
  })

  it("rebuilds the same amounts at the current price, and all stable below the range", () => {
    const o = orient(LIVE)!
    const now = o.amountsAt(o.price)
    expect(now.volatileAmount).toBeCloseTo(o.volatileAmount, 3)
    expect(now.stableAmount).toBeCloseTo(o.stableAmount, 0)
    expect(o.amountsAt(o.lower * 0.9).stableAmount).toBe(0)
    expect(o.amountsAt(o.upper * 1.1).volatileAmount).toBe(0)
  })

  it("IL vs HODL is zero at the entry price and negative away from it", () => {
    const o = orient(LIVE)!
    expect(ilVsHodl(o, o.price).ilUsd).toBeCloseTo(0, 6)
    const il = ilVsHodl(o, rangeMid(o))
    expect(il.ilUsd).toBeLessThan(0)
    expect(il.ilPct).toBeGreaterThan(-5)
  })

  it("skips a pair with no stablecoin, or two", () => {
    expect(orient({ ...LIVE, token0: { ...LIVE.token0, symbol: "WBTC" } })).toBeNull()
    expect(orient({ ...LIVE, token1: { ...LIVE.token1, symbol: "DAI" } })).toBeNull()
  })
})

describe("the spot-margin loop", () => {
  const rates = { wethSupplyApr: 3.71, wethLtv: 81, wethLiquidationThreshold: 84, usdcBorrowApr: 4.16 }
  it("sizes both legs and finds both liquidation prices", () => {
    const r = loop({ equityUsd: 10_000, leverage: 2, perpLeverage: 4, price: 2000, fundingApr: 10, rates })
    expect(r.spotUsd).toBe(20_000)
    expect(r.debtUsd).toBe(10_000)
    expect(r.healthFactor).toBeCloseTo(1.68, 2)
    // HF hits 1 when 10 ETH are worth 10,000 / 0.84.
    expect(r.spotLiqPrice).toBeCloseTo(1190.48, 1)
    expect(r.perpLiqPrice).toBeCloseTo(2460, 6)
    expect(r.capital).toBe(15_000)
    expect(r.netApy).toBeCloseTo(((20_000 * 13.71 - 10_000 * 4.16) / 100 / 15_000) * 100, 6)
    expect(r.warn).toBe(false)
    expect(r.maxLeverage).toBeCloseTo(5.26, 2)
  })

  it("warns when either leg gets close to liquidation", () => {
    expect(loop({ equityUsd: 10_000, leverage: 4.5, perpLeverage: 4, price: 2000, fundingApr: 10, rates }).warn).toBe(true)
    expect(loop({ equityUsd: 10_000, leverage: 2, perpLeverage: 10, price: 2000, fundingApr: 10, rates }).warn).toBe(true)
  })
})
