import { describe, expect, it } from "vitest"
import { payoffCurve, perpPnl, predictionPnl, type PerpLeg, type PredictionLeg } from "./payoff"

// Hand-computed case A: short 2 ETH at $3,000, hedged with $100 of YES on "ETH above $3,300" at 25¢.
// 100 / 0.25 = 400 shares, so a win is +$300 and a loss is -$100.
const shortEth: PerpLeg = { side: "short", size: 2, entry: 3000 }
const yesAbove: PredictionLeg = { stakeUsd: 100, price: 0.25, pays: { direction: "above", threshold: 3300 } }

// Case B: long 1 at $2,000, hedged with $100 of YES on "below $1,800" at 20¢: 500 shares, a win is +$400.
const longOne: PerpLeg = { side: "long", size: 1, entry: 2000 }
const yesBelow: PredictionLeg = { stakeUsd: 100, price: 0.2, pays: { direction: "below", threshold: 1800 } }

describe("legs", () => {
  it("prices the perp leg linearly and the prediction leg as a step", () => {
    expect(perpPnl(shortEth, 3100)).toBe(-200)
    expect(perpPnl(longOne, 2100)).toBe(100)
    expect(predictionPnl(yesAbove, 3300)).toBe(-100)
    expect(predictionPnl(yesAbove, 3300.01)).toBe(300)
    expect(predictionPnl(yesBelow, 1799)).toBe(400)
    expect(predictionPnl(yesBelow, 1800)).toBe(-100)
  })
})

describe("payoffCurve", () => {
  it("case A: points, max loss, breakeven, threshold step and drift", () => {
    const { points, summary } = payoffCurve(shortEth, yesAbove)!
    // Range: entry ±30% = $2,100 to $3,900 in 60 steps of $30; the grid point at $3,300 becomes its two limits.
    expect(points).toHaveLength(62)
    expect(points[0]).toEqual({ price: 2100, perp: 1800, prediction: -100, combined: 1700 })
    expect(points.at(-1)).toEqual({ price: 3900, perp: -1800, prediction: 300, combined: -1500 })
    expect(points.filter((p) => p.price === 3300).map((p) => p.combined)).toEqual([-700, -300])
    expect(summary).toEqual({
      shares: 400,
      winProfitUsd: 300,
      maxLossInRange: -1500,
      maxGainInRange: 1700,
      lossUnbounded: true,
      // Lost side: -2(S - 3000) - 100 = 0 at 2,950. Won side: 3,150 is not above 3,300, so no root there.
      breakevens: [2950],
      atThreshold: { threshold: 3300, notPaid: -700, paid: -300 },
      // Perp loses $600 at $3,300; the win covers $300 of it: 50% under-hedged.
      drift: 50,
    })
  })

  it("case B: three breakevens, including the jump across zero at the threshold, and an over-hedge", () => {
    const { points, summary } = payoffCurve(longOne, yesBelow)!
    expect(points.filter((p) => p.price === 1800).map((p) => p.combined)).toEqual([200, -300])
    // Won side: (S - 2000) + 400 = 0 at 1,600. Lost side: (S - 2000) - 100 = 0 at 2,100. The step at 1,800 goes +200 to -300.
    expect(summary.breakevens).toEqual([1600, 1800, 2100])
    expect(summary.atThreshold).toEqual({ threshold: 1800, notPaid: -300, paid: 200 })
    // Perp loses $200 at $1,800 and the win pays $400: covered twice over.
    expect(summary.drift).toBe(-100)
    expect(summary.lossUnbounded).toBe(false)
    // Range $1,400 to $2,600: worst is just above the threshold, -$300.
    expect(summary.maxLossInRange).toBe(-300)
    expect(summary.maxGainInRange).toBe(500)
  })

  it("widens the range so a far threshold is inside it, and honours an explicit range", () => {
    const far = payoffCurve(shortEth, { ...yesAbove, pays: { direction: "above", threshold: 6000 } })!
    // 1.2 × 3,000 / 3,000 = 120% of entry each way, floored at $0.
    expect(far.points[0].price).toBe(0)
    expect(far.points.at(-1)!.price).toBe(6600)
    const custom = payoffCurve(shortEth, yesAbove, { from: 2900, to: 3100, steps: 4 })!
    expect(custom.points.map((p) => p.price)).toEqual([2900, 2950, 3000, 3050, 3100])
    expect(custom.summary.atThreshold.paid).toBe(-300)
  })

  it("has no drift when the perp gains at the threshold", () => {
    expect(payoffCurve(shortEth, { ...yesAbove, pays: { direction: "below", threshold: 2800 } })!.summary.drift).toBeNull()
  })

  it.each([
    ["a zero size", { ...shortEth, size: 0 }, yesAbove],
    ["a price of 1", shortEth, { ...yesAbove, price: 1 }],
    ["a zero stake", shortEth, { ...yesAbove, stakeUsd: 0 }],
    ["a NaN threshold", shortEth, { ...yesAbove, pays: { direction: "above" as const, threshold: NaN } }],
  ])("refuses %s", (_, perp, pred) => {
    expect(payoffCurve(perp, pred)).toBeNull()
  })
})
