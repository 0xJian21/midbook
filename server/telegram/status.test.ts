import { describe, expect, it } from "vitest"
import { dash, pct, signedUsd } from "../../src/lib/format"
import { groupLegs } from "../../src/lib/hedge"
import { ADDRESS, demoPortfolio } from "./fixtures"
import { chunkText, formatStatus } from "./status"

const groupsOf = (p = demoPortfolio()) => groupLegs(p.positions, p.balances, p.markets)

describe("formatStatus", () => {
  const groups = groupsOf()
  const text = formatStatus(ADDRESS, groups)
  const sol = groups.find((g) => g.underlying === "SOL")!

  it("labels the data Live and names the address", () => {
    expect(text).toContain("Data: Live")
    expect(text).toContain(ADDRESS)
  })

  it("uses the shared formatter strings for drift, funding and liq distance", () => {
    expect(text).toContain(`Drift: ${pct(sol.drift!)}`)
    expect(text).toContain("Drift: +2.91%")
    expect(text).toContain(`Funding: ${pct(sol.fundingHourlyPct!, 5)} / h, ${pct(sol.fundingAnnualPct!)} / year`)
    expect(text).toContain("Funding: +0.00100% / h, +8.76% / year")
    expect(text).toContain(`Funding received: ${signedUsd(sol.fundingReceivedUsd!)}`)
    expect(text).toContain("Funding received: +$3.50")
    expect(text).toContain("Liq. distance: +10.00%")
  })

  it("flags drift and near liquidation with the thresholds, and none on a clean group", () => {
    expect(text).toContain("Flags: Drifted (over 2%), Near liquidation (under 25%)")
    expect(text).toMatch(/HYPE: hedged\n {2}Drift: 0\.00%[\s\S]*?Flags: none/)
  })

  it("shows a dash for missing values and never invents net PnL", () => {
    const p = demoPortfolio()
    delete p.positions[2].cumFunding
    p.positions[2].liquidationPx = null
    const t = formatStatus(ADDRESS, groupsOf(p))
    expect(t).toContain(`Funding received: ${dash}`)
    expect(t).toContain(`Liq. distance: ${dash}`)
    expect(t).not.toContain("Net PnL")
    expect(t).not.toContain("NaN")
  })

  it("says so when there are no groups", () => {
    expect(formatStatus(ADDRESS, [])).toContain("No hedge groups found")
    expect(formatStatus(ADDRESS, [], "alice.eth")).toContain(`Midbook status for alice.eth (${ADDRESS.slice(0, 6)}…${ADDRESS.slice(-4)})`)
  })
})

describe("chunkText", () => {
  it("keeps short text as one chunk", () => {
    expect(chunkText("a\nb")).toEqual(["a\nb"])
    expect(chunkText("")).toEqual([])
  })

  it("packs on line boundaries, never over max, and keeps every line", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i} ${"x".repeat(i)}`)
    const chunks = chunkText(lines.join("\n"), 100)
    expect(chunks.length).toBeGreaterThan(1)
    for (const c of chunks) {
      expect(c.length).toBeGreaterThan(0)
      expect(c.length).toBeLessThanOrEqual(100)
    }
    expect(chunks.join("\n").split("\n")).toEqual(lines)
  })

  it("hard-splits a single line longer than max without dropping content", () => {
    const long = "y".repeat(10_000)
    const chunks = chunkText(`head\n${long}\ntail`)
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(4096)
    const all = chunks.join("")
    expect(all.split("y").length - 1).toBe(10_000)
    expect(all).toContain("head")
    expect(all).toContain("tail")
  })

  it("never emits an empty chunk for blank-line runs", () => {
    const chunks = chunkText("a\n\n\n\nb", 3)
    expect(chunks.every((c) => c.length > 0 && c.length <= 3)).toBe(true)
    expect(chunks.join("")).toContain("a")
    expect(chunks.join("")).toContain("b")
  })
})
