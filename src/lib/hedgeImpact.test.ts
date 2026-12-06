import { describe, expect, it } from "vitest"
import { groupLegs } from "./hedge"
import { draftHedgeFix } from "./draft"
import { hedgeImpact } from "./hedgeImpact"

describe("hedgeImpact", () => {
  it("states the spot loss, what the short pays after the order, and the net for a 10% drop", () => {
    const g = groupLegs([], [{ coin: "UBTC", total: "0.1", hold: "0" }], { BTC: { markPx: 100_000, funding: 0 } })[0]
    const d = draftHedgeFix(g, undefined, undefined, 1, 500)!
    expect(hedgeImpact(g, d)).toEqual({ holdCoins: 0.1, holdUsd: 10_000, dropPct: 10, spotLoss: 1000, shortPays: 50, net: -950 })
  })
})
