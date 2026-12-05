import { describe, expect, it } from "vitest"
import {
  DEFAULT_PERP_USD,
  MAX_STAKE_USD,
  clampStake,
  coverStake,
  defaultStake,
  explainHedge,
  hedgeMarkets,
  hedgingOutcome,
  legsOf,
  niceTicks,
  payoffOf,
  paysOf,
  perpIntent,
  perpLegOf,
  polymarketIntent,
  type HedgeForm,
  type HedgeMarket,
} from "./predictionHedge"
import type { TrendingMarket } from "./signals/types"

const market = (id: string, question: string, yes: number, extra: Partial<TrendingMarket> = {}): TrendingMarket => ({
  id,
  question,
  slug: `m-${id}`,
  url: `https://polymarket.com/event/m-${id}`,
  outcomes: [
    { name: "Yes", price: yes },
    { name: "No", price: Number((1 - yes).toFixed(4)) },
  ],
  volume24h: 1000,
  endDate: null,
  underlying: "ETH",
  ...extra,
})

const above3300 = market("1", "Will Ethereum reach $3,300 in December?", 0.25)
const dip2500 = market("2", "Will Ethereum dip to $2,500 by December 31, 2026?", 0.2, { volume24h: 5000 })
const hm: HedgeMarket = { market: above3300, condition: { direction: "above", threshold: 3300 } }

// Hand-computed: short $6,000 of ETH at $3,000 = 2 ETH; $100 of YES on "above $3,300" at 25¢ = 400 shares.
const form: HedgeForm = { underlying: "ETH", side: "short", notionalUsd: 6000, entry: 3000, outcome: "Yes", stakeUsd: 100 }

describe("stake", () => {
  it("clamps to cents within $0 and the M6 per-order cap", () => {
    expect(MAX_STAKE_USD).toBe(500)
    expect(clampStake(12.345)).toBe(12.35)
    expect(clampStake(900)).toBe(500)
    expect(clampStake(-5)).toBe(0)
    expect(clampStake(Number.NaN)).toBe(0)
  })

  it("defaults to the suggestions' 5% of the perp notional, capped at $100", () => {
    expect(defaultStake({ ...form, notionalUsd: DEFAULT_PERP_USD })).toBe(5)
    expect(defaultStake(form)).toBe(100)
    expect(defaultStake({ ...form, notionalUsd: 0 })).toBe(0)
  })

  it("covers the perp's loss at the threshold: 2 × $300 = $600 loss, stake × 3 = 600 → $200", () => {
    expect(coverStake(form, hm)).toBe(200)
    // A $15,000 short loses $1,500 there; covering needs $500, the cap.
    expect(coverStake({ ...form, notionalUsd: 15000 }, hm)).toBe(500)
    // A long gains at $3,300, so there is nothing to cover.
    expect(coverStake({ ...form, side: "long" }, hm)).toBe(0)
  })
})

describe("markets and outcomes", () => {
  it("keeps live binary markets with a threshold for the underlying, nearest the mark first", () => {
    const sol = market("3", "Will Solana dip to $50?", 0.3, { underlying: "SOL" })
    const decided = market("4", "Will Ethereum reach $3,100 in December?", 0.99)
    const noPrice = market("5", "Will Ethereum flip Bitcoin?", 0.1)
    const multi = { ...market("6", "ETH above $3,000?", 0.5), outcomes: [{ name: "Up", price: 0.5 }, { name: "Down", price: 0.5 }] }
    const list = hedgeMarkets([dip2500, sol, decided, noPrice, multi, above3300], "ETH", 3000)
    expect(list.map((h) => h.market.id)).toEqual(["1", "2"])
    expect(list[1].condition).toEqual({ direction: "below", threshold: 2500 })
    // A long loses below the mark, so the $2,500 dip comes first even though $3,300 is nearer.
    const near = market("7", "Will Ethereum reach $3,100 in December?", 0.4)
    expect(hedgeMarkets([near, dip2500], "ETH", 3000, "long").map((h) => h.market.id)).toEqual(["2", "7"])
    // No mark: by 24h volume.
    expect(hedgeMarkets([above3300, dip2500], "ETH").map((h) => h.market.id)).toEqual(["2", "1"])
  })

  it("picks the outcome that pays against the perp, and states when it pays", () => {
    expect(hedgingOutcome("short", { direction: "above", threshold: 3300 })).toBe("Yes")
    expect(hedgingOutcome("short", { direction: "below", threshold: 2500 })).toBe("No")
    expect(hedgingOutcome("long", { direction: "below", threshold: 2500 })).toBe("Yes")
    expect(paysOf({ direction: "below", threshold: 2500 }, "No")).toEqual({ direction: "above", threshold: 2500 })
    expect(paysOf({ direction: "below", threshold: 2500 }, "Yes")).toEqual({ direction: "below", threshold: 2500 })
  })
})

describe("legs and payoff", () => {
  it("turns the form into payoff inputs", () => {
    expect(perpLegOf(form)).toEqual({ side: "short", size: 2, entry: 3000 })
    expect(perpLegOf({ ...form, notionalUsd: 0.00001 })).toBeNull()
    expect(legsOf(form, hm)).toEqual({
      perp: { side: "short", size: 2, entry: 3000 },
      pred: { stakeUsd: 100, price: 0.25, pays: { direction: "above", threshold: 3300 } },
    })
    // NO on the same question pays below, at the NO price.
    expect(legsOf({ ...form, outcome: "No" }, hm)!.pred).toEqual({ stakeUsd: 100, price: 0.75, pays: { direction: "below", threshold: 3300 } })
    expect(legsOf({ ...form, stakeUsd: 0 }, hm)).toBeNull()
    expect(legsOf({ ...form, stakeUsd: 10_000 }, hm)!.pred.stakeUsd).toBe(500)
  })

  it("prices the combined position (same numbers as payoff.ts case A)", () => {
    const s = payoffOf(form, hm)!.summary
    expect(s.atThreshold).toEqual({ threshold: 3300, notPaid: -700, paid: -300 })
    expect(s.drift).toBe(50)
    expect(s.breakevens).toEqual([2950])
  })
})

describe("leg composition", () => {
  it("states the short perp leg as a normal sell intent, M6-checked", () => {
    const d = perpIntent({ ...form, notionalUsd: 300 }, 1_000)!
    expect(d).toMatchObject({ underlying: "ETH", market: "ETH", side: "sell", size: 0.1, notionalUsd: 300, status: "drafted", createdAt: 1_000 })
    expect(d.id).toMatch(/^ETH-\d+$/)
    expect(d.decision).toEqual({ kind: "allow", rule: "within_caps" })
    // Over the $500 per-order cap: denied, as any intent would be.
    expect(perpIntent(form, 1_000)!.decision).toMatchObject({ kind: "deny", reason: "over_order_cap" })
  })

  it("never states a long leg (the testnet route only opens shorts) or an empty one", () => {
    expect(perpIntent({ ...form, side: "long" }, 1_000)).toBeNull()
    expect(perpIntent({ ...form, entry: 0 }, 1_000)).toBeNull()
  })

  it("makes the Polymarket leg a preview intent that is never executable", () => {
    const p = polymarketIntent(form, hm)!
    expect(p).toMatchObject({
      venue: "polymarket",
      mode: "preview",
      executable: false,
      marketId: "1",
      marketUrl: "https://polymarket.com/event/m-1",
      outcome: "Yes",
      price: 0.25,
      stakeUsd: 100,
      shares: 400,
      payoutUsd: 400,
      pays: { direction: "above", threshold: 3300 },
    })
    expect(p.why).toContain("Midbook does not place Polymarket orders")
  })
})

describe("explainHedge", () => {
  it("reads the combined position in plain words", () => {
    const lines = explainHedge(form, hm, payoffOf(form, hm)!)
    expect(lines[0]).toBe("You'd be short 2 ETH perp from $3,000.00 (about $6,000.00), plus $100.00 on YES, which pays $400.00 if ETH ends above $3,300.")
    expect(lines[1]).toBe("Just above $3,300 the combined P&L is −$300.00; on the other side the YES stake is lost and it is −$700.00.")
    expect(lines[2]).toBe("At the threshold the YES win covers 50% of the perp's loss: under-hedged.")
    expect(lines[3]).toContain("no floor")
  })

  it("says so when the leg pays the same way the perp already profits", () => {
    const f = { ...form, outcome: "No" }
    expect(explainHedge(f, hm, payoffOf(f, hm)!)[2]).toContain("adds to the bet instead of hedging it")
  })

  it("flags an over-hedge", () => {
    const f = { ...form, stakeUsd: 400 }
    expect(explainHedge(f, hm, payoffOf(f, hm)!)[2]).toBe("At the threshold the YES win is 100% more than the perp's loss: over-hedged, a net bet on the move.")
  })
})

describe("niceTicks", () => {
  it("covers the range in round steps", () => {
    expect(niceTicks(-20.36, 34.8)).toEqual([-40, -20, 0, 20, 40])
    expect(niceTicks(-700, 1700)).toEqual([-1000, -500, 0, 500, 1000, 1500, 2000])
    expect(niceTicks(39.11, 72.64, 6)).toEqual([30, 40, 50, 60, 70, 80])
    expect(niceTicks(0, 1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(niceTicks(5, 5)).toEqual([5])
  })
})
