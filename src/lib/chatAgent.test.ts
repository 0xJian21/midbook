import { describe, expect, it } from "vitest"
import { analyse, headlineOf } from "./chatAgent"
import { DEMO_PORTFOLIO } from "./demo"
import { groupLegs } from "./hedge"
import type { Portfolio } from "./hyperliquid"

const NOW = Date.UTC(2026, 11, 5, 12)

describe("analyse (demo portfolio)", () => {
  const a = analyse(DEMO_PORTFOLIO, NOW)

  it("runs the five checks in order", () => {
    expect(a.steps.map((s) => s.title)).toEqual([
      "Read Hyperliquid positions",
      "Grouped hedges",
      "Checked funding",
      "Liquidation distance",
      "Policy check",
    ])
    expect(a.steps[0].result).toBe("3 perps, 3 spot balances · account $100,000.00")
    expect(a.steps[1].result).toBe("3 hedge groups, ETH and SOL drifted past 2%")
    expect(a.steps[3]).toMatchObject({ result: "SOL 10.00% away, under 25%", status: "error" })
  })

  it("states the fix M6 allows (SOL, $300), not the denied ETH one", () => {
    expect(a.snapshot.focus).toBe("SOL")
    expect(a.fix).toMatchObject({ underlying: "SOL", side: "sell", size: 3, notionalUsd: 300, status: "drafted" })
    expect(a.fix?.decision.kind).toBe("allow")
    expect(a.steps[4].result).toBe("SOL fix ($300.00) within your limits")
    expect(a.steps[4].detail.join(" ")).toContain("Over the per-order cap of $500.00")
  })

  it("headline: share of spot covered by the shorts and the USD left uncovered", () => {
    // Spot 50,000 + 30,000 + 10,300 = 90,300; shorts 50,000 + 21,000 + 10,000 = 81,000.
    expect(a.headline.hedgedPct).toBeCloseTo((81000 / 90300) * 100, 6)
    expect(a.headline.exposedUsd).toBeCloseTo(9300, 6)
    expect(a.headline).toMatchObject({ groups: 3, risk: "breached" })
  })

  it("a fixed Adjust size is still M6-checked", () => {
    const small = analyse(DEMO_PORTFOLIO, NOW, 15)
    expect(small.fix).toMatchObject({ underlying: "ETH", notionalUsd: 15 })
    expect(small.fix?.decision.kind).toBe("allow")
  })
})

describe("analyse (edge cases)", () => {
  const empty: Portfolio = { ...DEMO_PORTFOLIO, positions: [], balances: [], markets: {} }

  it("an empty account has no groups, no fix and no headline percentage", () => {
    const a = analyse(empty, NOW)
    expect(a.fix).toBeNull()
    expect(a.snapshot.focus).toBeNull()
    expect(a.headline).toEqual({ hedgedPct: null, exposedUsd: 0, groups: 0, risk: "healthy" })
    expect(a.steps[1].result).toBe("No spot + perp short pairs")
    expect(a.steps[4].result).toBe("Nothing to fix")
  })

  it("a fully hedged account needs no fix", () => {
    const p: Portfolio = {
      ...DEMO_PORTFOLIO,
      positions: [DEMO_PORTFOLIO.positions[0]],
      balances: [DEMO_PORTFOLIO.balances[0]],
    }
    const a = analyse(p, NOW)
    expect(a.fix).toBeNull()
    expect(a.snapshot.focus).toBe("HYPE")
    expect(a.steps[4].result).toBe("No fix needed, drift within 2%")
    expect(headlineOf(groupLegs(p.positions, p.balances, p.markets))).toMatchObject({ hedgedPct: 100, exposedUsd: 0, risk: "healthy" })
  })
})
