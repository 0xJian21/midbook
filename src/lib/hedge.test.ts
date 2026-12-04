import { describe, expect, it } from "vitest"
import {
  DRIFT_ALERT_PCT,
  LIQ_DISTANCE_ABSURD_PCT,
  LIQ_DISTANCE_ALERT_PCT,
  MIN_LEG_RATIO,
  annualizedFundingPct,
  currentFundingPct,
  driftPct,
  formatPrice,
  groupLegs,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  liqDistancePct,
  underlyingOf,
} from "./hedge"

const position = (coin: string, szi: string, positionValue: string, extra = {}) => ({
  coin,
  szi,
  entryPx: "1",
  positionValue,
  unrealizedPnl: "0",
  leverage: { type: "cross", value: 3 },
  liquidationPx: null,
  ...extra,
})

describe("thresholds", () => {
  it("defaults", () => {
    expect(DRIFT_ALERT_PCT).toBe(2)
    expect(LIQ_DISTANCE_ALERT_PCT).toBe(25)
  })
})

describe("driftPct", () => {
  it("is positive when under-hedged", () => {
    expect(driftPct(1000, 900)).toBeCloseTo(10)
  })
  it("is negative when over-hedged", () => {
    expect(driftPct(1000, 1100)).toBeCloseTo(-10)
  })
  it("is zero when hedged", () => {
    expect(driftPct(1000, 1000)).toBe(0)
  })
  it("is null when spot notional is zero", () => {
    expect(driftPct(0, 500)).toBeNull()
  })
})

describe("isDriftAlert", () => {
  it("does not alert at exactly 2%", () => {
    expect(isDriftAlert(driftPct(100, 98))).toBe(false)
  })
  it("alerts just over 2%, either side", () => {
    expect(isDriftAlert(2.01)).toBe(true)
    expect(isDriftAlert(-2.01)).toBe(true)
  })
  it("does not alert on null", () => {
    expect(isDriftAlert(null)).toBe(false)
  })
})

describe("liqDistancePct", () => {
  it("is signed (liq - mark) / mark", () => {
    expect(liqDistancePct(75, 60)).toBeCloseTo(25)
    expect(liqDistancePct(45, 60)).toBeCloseTo(-25)
  })
  it("is null when liq price is missing or mark is zero", () => {
    expect(liqDistancePct(null, 60)).toBeNull()
    expect(liqDistancePct(75, 0)).toBeNull()
  })
})

describe("isLiqAlert", () => {
  it("alerts under 25% and not at or over it", () => {
    expect(isLiqAlert(24.9)).toBe(true)
    expect(isLiqAlert(-24.9)).toBe(true)
    expect(isLiqAlert(25)).toBe(false)
    expect(isLiqAlert(80)).toBe(false)
  })
  it("does not alert on null", () => {
    expect(isLiqAlert(null)).toBe(false)
  })
})

describe("funding", () => {
  it("annualizes the hourly rate", () => {
    expect(annualizedFundingPct(0.0000125)).toBeCloseTo(10.95)
  })
  it("shows the hourly rate as a percent", () => {
    expect(currentFundingPct(0.0000125)).toBeCloseTo(0.00125)
  })
})

describe("formatPrice", () => {
  it("uses 2 decimals from 1 up", () => {
    expect(formatPrice(63.8)).toBe("$63.80")
    expect(formatPrice(3600.5)).toBe("$3,600.50")
  })
  it("keeps 4 significant digits below 1", () => {
    expect(formatPrice(0.5)).toBe("$0.5000")
    expect(formatPrice(0.00001234)).toBe("$0.00001234")
  })
  it("formats zero", () => {
    expect(formatPrice(0)).toBe("$0.00")
  })
})

describe("underlyingOf", () => {
  it("maps spot tokens to perp underlyings", () => {
    expect(underlyingOf("UBTC")).toBe("BTC")
    expect(underlyingOf("UETH")).toBe("ETH")
    expect(underlyingOf("USOL")).toBe("SOL")
    expect(underlyingOf("UPUMP")).toBe("PUMP")
    expect(underlyingOf("UFART")).toBe("FARTCOIN")
    expect(underlyingOf("UBONK")).toBe("kBONK")
  })
  it("returns other coins unchanged", () => {
    expect(underlyingOf("HYPE")).toBe("HYPE")
  })
})

describe("groupLegs", () => {
  const marks = {
    HYPE: { markPx: 60, funding: 0.0000125 },
    ETH: { markPx: 3000, funding: 0.00001 },
  }

  it("forms a hedged group from spot + perp short", () => {
    const [g] = groupLegs(
      [position("HYPE", "-1000", "60000", { cumFunding: { sinceOpen: "-12.5" }, liquidationPx: "90" })],
      [{ coin: "HYPE", total: "1000", hold: "0" }],
      marks,
    )
    expect(g.underlying).toBe("HYPE")
    expect(g.hedged).toBe(true)
    expect(g.spotNotional).toBe(60000)
    expect(g.perpShortNotional).toBe(60000)
    expect(g.drift).toBe(0)
    expect(g.mark).toBe(60)
    expect(g.fundingHourlyPct).toBeCloseTo(0.00125)
    expect(g.fundingAnnualPct).toBeCloseTo(10.95)
    expect(g.fundingReceivedUsd).toBeCloseTo(12.5)
    expect(g.liqDistance).toBeCloseTo(50)
  })

  it("groups UETH spot with the ETH perp and reports drift", () => {
    const [g] = groupLegs(
      [position("ETH", "-7", "21000")],
      [{ coin: "UETH", total: "10", hold: "0" }],
      marks,
    )
    expect(g.underlying).toBe("ETH")
    expect(g.hedged).toBe(true)
    expect(g.spotNotional).toBe(30000)
    expect(g.drift).toBeCloseTo(30)
    expect(g.liqDistance).toBeNull()
    expect(g.fundingReceivedUsd).toBeNull()
  })

  it("keeps a spot-only coin as an unhedged leg with no drift", () => {
    const [g] = groupLegs([], [{ coin: "HYPE", total: "5", hold: "0" }], marks)
    expect(g.hedged).toBe(false)
    expect(g.perp).toBeUndefined()
    expect(g.drift).toBeNull()
    expect(g.spotNotional).toBe(300)
  })

  it("keeps a perp-only short and a perp long as unhedged legs", () => {
    const groups = groupLegs(
      [position("HYPE", "-10", "600"), position("ETH", "2", "6000")],
      [],
      marks,
    )
    expect(groups.map((g) => [g.underlying, g.hedged, g.drift])).toEqual([
      ["HYPE", false, null],
      ["ETH", false, null],
    ])
    expect(groups[0].perpShortNotional).toBe(600)
    expect(groups[1].perpShortNotional).toBe(0)
  })

  it("does not hedge spot with a perp long", () => {
    const [g] = groupLegs(
      [position("ETH", "2", "6000")],
      [{ coin: "ETH", total: "2", hold: "0" }],
      marks,
    )
    expect(g.hedged).toBe(false)
    expect(g.drift).toBeNull()
  })

  it("skips stablecoins", () => {
    const groups = groupLegs(
      [],
      ["USDC", "USDT0", "USDE", "USDH"].map((coin) => ({ coin, total: "100", hold: "0" })),
      marks,
    )
    expect(groups).toEqual([])
  })

  it("has no notional for spot without a mark", () => {
    const [g] = groupLegs([], [{ coin: "ZZZ", total: "5", hold: "0" }], marks)
    expect(g.spotNotional).toBeNull()
  })

  it("does not hedge a short with a negative (borrowed) spot balance", () => {
    const [g] = groupLegs(
      [position("HYPE", "-100", "6000")],
      [{ coin: "HYPE", total: "-100", hold: "0" }],
      marks,
    )
    expect(g.hedged).toBe(false)
    expect(g.drift).toBeNull()
  })

  it("drops zero-balance spot entries", () => {
    expect(groupLegs([], [{ coin: "HYPE", total: "0", hold: "0" }], marks)).toEqual([])
  })
})

describe("spot dust", () => {
  const marks = { HYPE: { markPx: 100, funding: 0.00001 } }
  // Perp short is always 10000 notional; spot varies.
  const group = (spotTotal: string) =>
    groupLegs(
      [position("HYPE", "-100", "10000")],
      [{ coin: "HYPE", total: spotTotal, hold: "0" }],
      marks,
    )[0]

  it("has the ratio constant", () => {
    expect(MIN_LEG_RATIO).toBe(0.01)
  })
  it("leaves dust spot vs a big short ungrouped", () => {
    const g = group("0.042")
    expect(g.hedged).toBe(false)
    expect(g.drift).toBeNull()
  })
  it("groups exactly at the ratio", () => {
    const g = group("1")
    expect(g.hedged).toBe(true)
    expect(g.drift).toBeCloseTo(-9900)
  })
  it("leaves just under the ratio ungrouped", () => {
    expect(group("0.99").hedged).toBe(false)
  })
  it("leaves a dust short vs a big spot ungrouped", () => {
    const [g] = groupLegs(
      [position("HYPE", "-0.5", "50")],
      [{ coin: "HYPE", total: "100", hold: "0" }],
      marks,
    )
    expect(g.hedged).toBe(false)
  })
  it("still groups a real drift (spot 28k vs short 6.6k)", () => {
    const [g] = groupLegs(
      [position("HYPE", "-66", "6600")],
      [{ coin: "HYPE", total: "280", hold: "0" }],
      marks,
    )
    expect(g.hedged).toBe(true)
    expect(g.drift).toBeCloseTo(76.43, 1)
  })
})

describe("isLiqDistanceAbsurd", () => {
  it("is above 1000% in magnitude", () => {
    expect(LIQ_DISTANCE_ABSURD_PCT).toBe(1000)
    expect(isLiqDistanceAbsurd(1000)).toBe(false)
    expect(isLiqDistanceAbsurd(1000.1)).toBe(true)
    expect(isLiqDistanceAbsurd(-1500)).toBe(true)
    expect(isLiqDistanceAbsurd(50)).toBe(false)
  })
  it("is false for null", () => {
    expect(isLiqDistanceAbsurd(null)).toBe(false)
  })
})

describe("groupLegs szDecimals", () => {
  it("carries the market's szDecimals onto the group", () => {
    const [g] = groupLegs([], [{ coin: "HYPE", total: "5", hold: "0" }], {
      HYPE: { markPx: 10, funding: 0, szDecimals: 2 },
    })
    expect(g.szDecimals).toBe(2)
  })
  it("leaves it undefined when the market does not carry it", () => {
    const [g] = groupLegs([], [{ coin: "HYPE", total: "5", hold: "0" }], { HYPE: { markPx: 10, funding: 0 } })
    expect(g.szDecimals).toBeUndefined()
  })
})
