import { describe, expect, it } from "vitest"
import { DEMO_PORTFOLIO } from "../demo"
import { groupLegs } from "../hedge"
import { suggestHedges } from "./suggest"
import { failedStep, marketLine, noUnderlyingsStep, pickSuggestions, trendsStep, trendUnderlyings } from "./trends"
import type { TrendingMarket } from "./types"

const market = (id: string, underlying: TrendingMarket["underlying"], question: string, yes: number, volume24h = 1000): TrendingMarket => ({
  id,
  question,
  slug: `m-${id}`,
  url: `https://polymarket.com/event/m-${id}`,
  outcomes: [
    { name: "Yes", price: yes },
    { name: "No", price: Number((1 - yes).toFixed(4)) },
  ],
  volume24h,
  endDate: null,
  underlying,
})

const demoGroups = () => groupLegs(DEMO_PORTFOLIO.positions, DEMO_PORTFOLIO.balances, DEMO_PORTFOLIO.markets)

describe("trendUnderlyings", () => {
  it("lists the portfolio's supported underlyings in the fixed order", () => {
    expect(trendUnderlyings(demoGroups())).toEqual(["ETH", "SOL", "HYPE"])
    expect(trendUnderlyings([])).toEqual([])
  })
})

describe("trendsStep", () => {
  it("states how many markets came back and for which underlyings", () => {
    const markets = [market("1", "ETH", "Will ETH be above $4,000 on Dec 31?", 0.22, 1_250_000), market("2", "BTC", "Bitcoin up or down?", 0.5)]
    const step = trendsStep(markets, ["ETH", "BTC", "SOL"])
    expect(step).toMatchObject({ id: "polymarket", title: "Checked Polymarket trends", result: "2 markets for ETH and BTC", status: "ok" })
    expect(step.detail[0]).toBe("ETH · Will ETH be above $4,000 on Dec 31? · Yes 22% · $1.3M 24h volume")
    expect(step.detail.at(-1)).toMatch(/read-only, no key, no orders/)
    expect(trendsStep([markets[0]], ["ETH"]).result).toBe("1 market for ETH")
  })

  it("says so when nothing matches, and caps the detail lines", () => {
    expect(trendsStep([], ["SOL"])).toMatchObject({ result: "No matching markets", detail: [expect.stringContaining("SOL"), expect.any(String)] })
    const many = Array.from({ length: 12 }, (_, i) => market(String(i), "ETH", `Will ETH be above $${4000 + i}?`, 0.3))
    const detail = trendsStep(many, ["ETH"]).detail
    expect(detail).toHaveLength(9)
    expect(detail[7]).toBe("…and 5 more")
  })

  it("has fixed steps for no underlyings and for a failure", () => {
    expect(noUnderlyingsStep().result).toBe("No ETH, BTC, SOL or HYPE positions to match")
    expect(failedStep("Polymarket's public API did not answer")).toMatchObject({ result: "Failed", status: "error" })
  })

  it("quotes the leading outcome of a non-binary market", () => {
    const m = { ...market("9", "SOL", "Solana up or down today?", 0.5), outcomes: [{ name: "Up", price: 0.61 }, { name: "Down", price: 0.39 }] }
    expect(marketLine(m)).toBe("SOL · Solana up or down today? · Up 61% · $1K 24h volume")
  })
})

describe("the demo portfolio against trending markets", () => {
  it("suggests a NO leg for the net-long ETH and nothing for the balanced HYPE", () => {
    const markets = [
      market("1", "ETH", "Will Ethereum be above $3,200 on December 31?", 0.4),
      market("2", "HYPE", "Will HYPE be above $60 on December 31?", 0.3),
      market("3", "ETH", "Ethereum Up or Down on December 5?", 0.5),
    ]
    const out = suggestHedges(demoGroups(), markets)
    expect(out.map((s) => [s.underlying, s.kind, s.intent?.outcome ?? null])).toEqual([
      ["ETH", "hedge", "No"],
      ["ETH", "related", null],
    ])
    expect(out[0].intent).toMatchObject({ venue: "polymarket", mode: "preview", executable: false, stakeUsd: 100 })
  })
})

describe("pickSuggestions", () => {
  it("keeps at most two legs per underlying and three in all, then up to three related markets", () => {
    const markets = [
      ...[3100, 3200, 3300, 2900].map((t, i) => market(`e${i}`, "ETH", `Will ETH be above $${t} on Dec 31?`, 0.4)),
      market("s1", "SOL", "Will Solana dip to $90 by December 31?", 0.3),
      ...[1, 2, 3, 4].map((i) => market(`r${i}`, "ETH", `Ethereum Up or Down on December ${i}?`, 0.5, i)),
    ]
    const picked = pickSuggestions(suggestHedges(demoGroups(), markets, { limit: 50 }))
    expect(picked.filter((s) => s.kind === "hedge").map((s) => s.underlying)).toEqual(["ETH", "ETH", "SOL"])
    expect(picked.filter((s) => s.kind === "related")).toHaveLength(3)
  })
})
