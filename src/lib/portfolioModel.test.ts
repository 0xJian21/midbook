import { describe, expect, it } from "vitest"
import { DEMO_PORTFOLIO } from "./demo"
import { analysePortfolio, applyFilters, byPlatform, cleanLinks, itemsOf, linkStats, parseLinks, totalUsd } from "./portfolioModel"

const list = [{ address: "demo", portfolio: DEMO_PORTFOLIO }]
const items = itemsOf(list)
const get = (id: string) => items.find((i) => i.id === id)!

describe("itemsOf", () => {
  it("turns perps and spot into platform-typed items valued in USD", () => {
    expect(get("demo:perp:ETH")).toMatchObject({ platform: "perps", venue: "Hyperliquid", side: "short", valueUsd: 21000, coin: "ETH" })
    // Spot is priced at the perp mark of its underlying: 10 UETH at $3,000.
    expect(get("demo:spot:UETH")).toMatchObject({ platform: "spot", side: "long", valueUsd: 30000, coin: "ETH" })
    expect(items).toHaveLength(6)
  })
})

describe("filters and grouping", () => {
  it("empty filters mean all; a platform filter keeps only that type", () => {
    expect(applyFilters(items, { platforms: [], venues: [] })).toHaveLength(6)
    expect(applyFilters(items, { platforms: ["spot"], venues: [] }).every((i) => i.platform === "spot")).toBe(true)
    expect(applyFilters(items, { platforms: [], venues: ["Polymarket"] })).toHaveLength(0)
  })

  it("groups by platform, biggest first, skipping empty types", () => {
    const g = byPlatform(items)
    expect(g.map((x) => x.platform)).toEqual(["perps", "spot"])
    expect(g[0].items[0].coin).toBe("HYPE")
    expect(totalUsd(items)).toBe(81000 + 90300)
  })
})

describe("links", () => {
  it("a spot linked to a short shows net exposure and drift; to a long, they add up", () => {
    expect(linkStats(get("demo:spot:USOL"), get("demo:perp:SOL"), 2)).toEqual({ netUsd: 300, driftPct: expect.closeTo(2.9126, 3), drifted: true })
    const long = { ...get("demo:perp:SOL"), side: "long" as const }
    expect(linkStats(get("demo:spot:USOL"), long, 2)).toMatchObject({ netUsd: 20300, driftPct: null, drifted: false })
  })

  it("keeps links to positions that still exist, one per spot, and parses only well-formed ones", () => {
    const m = { question: "Will SOL dip?", outcome: "Yes", price: 0.3 }
    const links = cleanLinks(
      [
        { spotId: "demo:spot:USOL", perpId: "demo:perp:ETH" },
        { spotId: "demo:spot:USOL", perpId: "demo:perp:SOL" },
        { spotId: "demo:spot:GONE", perpId: "demo:perp:SOL" },
        { spotId: "demo:spot:HYPE", market: m },
      ],
      items,
    )
    expect(links).toEqual([
      { spotId: "demo:spot:USOL", perpId: "demo:perp:SOL" },
      { spotId: "demo:spot:HYPE", market: m },
    ])
    expect(parseLinks(JSON.stringify([...links, { spotId: 1 }, { spotId: "x", market: { question: 2 } }]))).toEqual(links)
    expect(parseLinks("{nope")).toEqual([])
  })

  it("reads old links without a coverage, keeps a valid one and drops an invalid one", () => {
    const stored = JSON.stringify([
      { spotId: "a", perpId: "b" },
      { spotId: "c", perpId: "d", coveragePct: 50 },
      { spotId: "e", perpId: "f", coveragePct: 400 },
      { spotId: "g", perpId: "h", coveragePct: "75" },
      { spotId: "i", perpId: "j", coveragePct: -1 },
    ])
    expect(parseLinks(stored)).toEqual([
      { spotId: "a", perpId: "b" },
      { spotId: "c", perpId: "d", coveragePct: 50 },
      { spotId: "e", perpId: "f" },
      { spotId: "g", perpId: "h" },
      { spotId: "i", perpId: "j" },
    ])
  })
})

describe("analysePortfolio", () => {
  it("reports concentration, unhedged exposure, drift and funding, and the drifted groups", () => {
    const a = analysePortfolio(items, list, 2)
    expect(a.findings.map((f) => f.id)).toEqual(["concentration", "unhedged", "drift", "funding"])
    expect(a.findings[0].text).toContain("HYPE is")
    expect(a.findings[2].text).toContain("past your 2% threshold")
    expect(a.drifted.map((d) => d.group.underlying)).toEqual(expect.arrayContaining(["SOL"]))
    expect(a.findings[3].text).toMatch(/earn about \$/)
  })

  it("the threshold decides what counts as drifted (ETH is 30% off, SOL 2.9%)", () => {
    expect(analysePortfolio(items, list, 5).drifted.map((d) => d.group.underlying)).toEqual(["ETH"])
    expect(analysePortfolio(items, list, 50).drifted).toHaveLength(0)
  })
})
