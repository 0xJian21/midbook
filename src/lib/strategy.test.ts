import { describe, expect, it } from "vitest"
import type { HedgeGroup } from "./hedge"
import { legsText, strategyStatus } from "./strategy"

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

describe("strategyStatus", () => {
  it("healthy when neither alert fires", () => {
    expect(strategyStatus(g({}))).toBe("healthy")
  })
  it("drifting on a drift alert", () => {
    expect(strategyStatus(g({ drift: 30 }))).toBe("drifting")
    expect(strategyStatus(g({ drift: -3 }))).toBe("drifting")
  })
  it("breached on a liq-distance alert, and it wins over drift", () => {
    expect(strategyStatus(g({ liqDistance: 10 }))).toBe("breached")
    expect(strategyStatus(g({ liqDistance: 10, drift: 30 }))).toBe("breached")
  })
  it("a hedge with an unknown liq distance is judged on drift", () => {
    expect(strategyStatus(g({ liqDistance: null }))).toBe("healthy")
    expect(strategyStatus(g({ liqDistance: null, drift: 30 }))).toBe("drifting")
  })
  it("unknown when neither drift nor liq distance can be computed", () => {
    expect(strategyStatus(g({ drift: null, liqDistance: null, hedged: false }))).toBe("unknown")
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
