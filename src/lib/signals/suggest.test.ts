import { describe, expect, it } from "vitest"
import { groupLegs, type HedgeGroup } from "../hedge"
import type { PerpPosition } from "../hyperliquid"
import { MAX_STAKE_USD, exposureOf, parseCondition, stakeFor, suggestHedges } from "./suggest"
import type { TrendingMarket } from "./types"

const perp = (coin: string, szi: string, mark: number): PerpPosition => ({
  coin,
  szi,
  entryPx: String(mark),
  positionValue: String(Math.abs(Number(szi)) * mark),
  unrealizedPnl: "0",
  leverage: { type: "cross", value: 3 },
  liquidationPx: null,
})
const groups = (positions: PerpPosition[], spot: { coin: string; total: string }[], marks: Record<string, number>): HedgeGroup[] =>
  groupLegs(
    positions,
    spot.map((s) => ({ ...s, hold: "0" })),
    Object.fromEntries(Object.entries(marks).map(([k, markPx]) => [k, { markPx, funding: 0 }])),
  )

const market = (id: string, question: string, yes: number, underlying: TrendingMarket["underlying"] = "ETH", volume24h = 1000): TrendingMarket => ({
  id,
  question,
  slug: `m-${id}`,
  url: `https://polymarket.com/event/m-${id}`,
  outcomes: [
    { name: "Yes", price: yes },
    { name: "No", price: Number((1 - yes).toFixed(4)) },
  ],
  volume24h,
  endDate: "2026-12-31T00:00:00.000Z",
  underlying,
})

describe("parseCondition", () => {
  it.each([
    ["Will ETH be above $4,000 on Dec 31?", "above", 4000],
    ["Will the price of Ethereum be above $1,400 on December 5?", "above", 1400],
    ["Will Bitcoin reach $90,000 by December 31, 2026?", "above", 90000],
    ["Will Bitcoin hit $100k in 2026?", "above", 100000],
    ["Will Bitcoin dip to $40,000 by December 31, 2026?", "below", 40000],
    ["Will Solana dip to $50 by December 31, 2026?", "below", 50],
    ["Will HYPE close below $12.5 on Friday?", "below", 12.5],
    ["Will ETH fall to $1,000 in December?", "below", 1000],
  ])("%s", (q, direction, threshold) => {
    expect(parseCondition(q)).toEqual({ direction, threshold })
  })

  it.each([
    "Will Satoshi move any Bitcoin in 2026?",
    "Bitcoin Up or Down on December 5?",
    "Will ETH be between $1,400 and $1,500 on December 5?",
    "Will ETH trade at $4,000?",
  ])("finds no direction in %s", (q) => {
    expect(parseCondition(q)).toBeNull()
  })
})

describe("exposureOf", () => {
  it("reads a perp-only short", () => {
    const [g] = groups([perp("ETH", "-2.1", 3000)], [], { ETH: 3000 })
    expect(exposureOf(g)).toEqual({ underlying: "ETH", side: "short", size: 2.1, notionalUsd: 6300, mark: 3000, spotSize: 0, perpSize: -2.1 })
  })

  it("nets a basis trade to its residual", () => {
    const [g] = groups([perp("ETH", "-2", 3000)], [{ coin: "ETH", total: "2.5" }], { ETH: 3000 })
    expect(exposureOf(g)).toMatchObject({ side: "long", size: 0.5, notionalUsd: 1500 })
  })

  it("skips a flat hedge, dust, a borrow and a missing mark", () => {
    expect(exposureOf(groups([perp("ETH", "-2", 3000)], [{ coin: "ETH", total: "2" }], { ETH: 3000 })[0])).toBeNull()
    expect(exposureOf(groups([perp("ETH", "-0.001", 3000)], [], { ETH: 3000 })[0])).toBeNull()
    expect(exposureOf(groups([], [{ coin: "ETH", total: "-5" }], { ETH: 3000 })[0])).toBeNull()
    expect(exposureOf(groups([perp("ETH", "-2", 3000)], [], {})[0])).toBeNull()
  })
})

describe("stakeFor", () => {
  it("is 5% of the exposure, at least $1, capped at $100", () => {
    const e = (notionalUsd: number) => ({ underlying: "ETH", side: "short" as const, size: 1, notionalUsd, mark: 1, spotSize: 0, perpSize: -1 })
    expect(stakeFor(e(6300))).toBe(MAX_STAKE_USD)
    expect(stakeFor(e(500))).toBe(25)
    expect(stakeFor(e(12))).toBe(1)
    expect(MAX_STAKE_USD).toBeLessThan(500)
  })
})

describe("suggestHedges", () => {
  const short = groups([perp("ETH", "-2.1", 3000)], [], { ETH: 3000 })

  it("suggests YES on an 'above' market for a short, as a non-executable preview", () => {
    const [s] = suggestHedges(short, [market("1", "Will ETH be above $4,000 on Dec 31?", 0.22)])
    expect(s.kind).toBe("hedge")
    expect(s.text).toBe("You're short 2.1 ETH perps; 'Will ETH be above $4,000 on Dec 31?' is at 22% YES. A YES leg would pay if ETH rallies past $4,000, against your short.")
    expect(s.intent).toMatchObject({
      venue: "polymarket",
      mode: "preview",
      executable: false,
      marketId: "1",
      marketUrl: "https://polymarket.com/event/m-1",
      outcome: "Yes",
      price: 0.22,
      stakeUsd: 100,
      // 100 / 0.22 = 454.545… shares, each paying $1.
      shares: 454.55,
      payoutUsd: 454.55,
      pays: { direction: "above", threshold: 4000 },
    })
    expect(s.intent!.why).toMatch(/^Preview only: \$100 on YES at 22¢ buys 454\.55 shares that pay \$454\.55 if ETH ends up above \$4,000/)
    expect(s.intent!.why).toMatch(/does not place Polymarket orders/)
  })

  it("suggests NO on an 'above' market for a long, and YES on a 'dip' market", () => {
    const long = groups([perp("ETH", "1.5", 3000)], [], { ETH: 3000 })
    const [above] = suggestHedges(long, [market("2", "Will ETH be above $3,200 on Dec 31?", 0.4)])
    expect(above.intent).toMatchObject({ outcome: "No", price: 0.6, pays: { direction: "below", threshold: 3200 } })
    expect(above.text).toContain("A NO leg would pay if ETH stays below $3,200, against your long.")
    const [dip] = suggestHedges(long, [market("3", "Will Ethereum dip to $2,500 by December 31, 2026?", 0.3)])
    expect(dip.intent).toMatchObject({ outcome: "Yes", price: 0.3, pays: { direction: "below", threshold: 2500 }, stakeUsd: 100 })
    expect(dip.text).toContain("A YES leg would pay if ETH falls below $2,500, against your long.")
  })

  it("suggests NO on a 'dip' market for a short", () => {
    const [s] = suggestHedges(short, [market("4", "Will ETH dip to $2,500 in December?", 0.7)])
    expect(s.intent).toMatchObject({ outcome: "No", pays: { direction: "above", threshold: 2500 } })
    expect(s.text).toContain("stays above $2,500")
  })

  it("describes a net basis residual", () => {
    const g = groups([perp("ETH", "-2", 3000)], [{ coin: "ETH", total: "2.5" }], { ETH: 3000 })
    const [s] = suggestHedges(g, [market("5", "Will ETH dip to $2,500 in December?", 0.3)])
    expect(s.text).toMatch(/^You're net long 0\.5 ETH \(2\.5 spot, 2 perp short\);/)
    // 5% of $1,500.
    expect(s.intent!.stakeUsd).toBe(75)
  })

  it("ranks thresholds near the mark first, related markets last, and caps the list", () => {
    const list = suggestHedges(
      short,
      [
        market("far", "Will ETH reach $7,500 by December 31, 2026?", 0.05),
        market("rel", "Will Ethereum ETF flows turn positive?", 0.5, "ETH", 1e7),
        market("near", "Will ETH be above $3,300 on Dec 31?", 0.3),
        market("btc", "Will Bitcoin reach $90,000?", 0.1, "BTC"),
      ],
      { limit: 3 },
    )
    expect(list.map((s) => s.market.id)).toEqual(["near", "far", "rel"])
    const rel = list[2]
    expect(rel).toMatchObject({ kind: "related", intent: null, condition: null })
    expect(rel.text).toContain("related market: 'Will Ethereum ETF flows turn positive?' (Yes at 50%)")
  })

  it("skips all-but-decided markets and markets for other underlyings", () => {
    expect(suggestHedges(short, [market("x", "Will ETH be above $1,000?", 0.995), market("y", "Will BTC be above $1?", 0.5, "BTC")])).toEqual([])
  })

  it("treats a non-binary market as related", () => {
    const m: TrendingMarket = { ...market("z", "ETH above $4,000 by when?", 0.5), outcomes: [{ name: "March", price: 0.3 }, { name: "June", price: 0.5 }, { name: "Never", price: 0.2 }] }
    const [s] = suggestHedges(short, [m])
    expect(s).toMatchObject({ kind: "related", intent: null })
    expect(s.text).toContain("(June at 50%)")
  })
})

describe("hedge legs that pay too little", () => {
  it("shows a near-certain leg as related, not as a hedge", async () => {
    const { suggestHedges, HEDGE_MAX_PRICE } = await import("./suggest")
    const group = {
      underlying: "ETH",
      spot: { coin: "ETH", size: 10, notionalUsd: 30000, markPx: 3000 },
      perp: { coin: "ETH", size: -7, notionalUsd: 21000, markPx: 3000 },
    } as unknown as Parameters<typeof suggestHedges>[0][number]
    const market = (id: string, noPrice: number) => ({
      id,
      question: "Will Ethereum reach $3,500 in December?",
      slug: id,
      url: `https://polymarket.com/event/${id}`,
      outcomes: [
        { name: "Yes", price: 1 - noPrice },
        { name: "No", price: noPrice },
      ],
      volume24h: 1000,
      endDate: null,
      underlying: "ETH" as const,
    })
    const out = suggestHedges([group], [market("dear", 0.98), market("cheap", 0.4)])
    const hedges = out.filter((s) => s.kind === "hedge")
    expect(hedges.every((s) => s.intent!.price <= HEDGE_MAX_PRICE)).toBe(true)
    expect(out.find((s) => s.market.id === "dear")?.kind ?? "related").toBe("related")
  })
})
