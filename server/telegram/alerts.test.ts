import { describe, expect, it } from "vitest"
import { groupLegs, type HedgeGroup } from "../../src/lib/hedge"
import { evaluateAlerts, INITIAL_ALERT_STATE, type AlertState } from "./alerts"
import { ADDRESS, demoPortfolio, withFunding } from "./fixtures"

const groupsOf = (p = demoPortfolio()): HedgeGroup[] => groupLegs(p.positions, p.balances, p.markets)
const kinds = (r: { alerts: { kind: string; underlying: string }[] }) => r.alerts.map((a) => `${a.kind}:${a.underlying}`).sort()

describe("evaluateAlerts", () => {
  it("fires drift and liquidation alerts on the breach fixture, naming group, figure and threshold", () => {
    const r = evaluateAlerts(ADDRESS, groupsOf(), INITIAL_ALERT_STATE)
    expect(kinds(r)).toEqual(["drift:ETH", "drift:SOL", "liquidation:SOL"])
    const text = (k: string, u: string) => r.alerts.find((a) => a.kind === k && a.underlying === u)!.text
    expect(text("drift", "ETH")).toBe("ETH hedge drift is +30.00%, over the 2% alert threshold.")
    expect(text("liquidation", "SOL")).toBe("SOL liquidation distance is +10.00%, under the 25% alert threshold.")
  })

  it("is quiet while the same breach stands", () => {
    const first = evaluateAlerts(ADDRESS, groupsOf(), INITIAL_ALERT_STATE)
    const second = evaluateAlerts(ADDRESS, groupsOf(), first.next)
    expect(second.alerts).toEqual([])
    expect(evaluateAlerts(ADDRESS, groupsOf(), second.next).alerts).toEqual([])
  })

  it("re-arms after the breach clears", () => {
    const first = evaluateAlerts(ADDRESS, groupsOf(), INITIAL_ALERT_STATE)
    const calm = demoPortfolio()
    calm.balances = calm.balances.map((b) => (b.coin === "UETH" ? { ...b, total: "7" } : b.coin === "USOL" ? { ...b, total: "100" } : b))
    calm.positions[2].liquidationPx = "150"
    const cleared = evaluateAlerts(ADDRESS, groupsOf(calm), first.next)
    expect(cleared.alerts).toEqual([])
    expect(kinds(evaluateAlerts(ADDRESS, groupsOf(), cleared.next))).toEqual(["drift:ETH", "drift:SOL", "liquidation:SOL"])
  })

  it("never alerts on funding at the first observation, then once per sign flip", () => {
    const pos = withFunding(demoPortfolio(), "HYPE", 0.00001)
    const a = evaluateAlerts(ADDRESS, groupsOf(pos), INITIAL_ALERT_STATE)
    expect(a.alerts.filter((x) => x.kind === "funding")).toEqual([])
    const neg = withFunding(pos, "HYPE", -0.00002)
    const b = evaluateAlerts(ADDRESS, groupsOf(neg), a.next)
    expect(b.alerts.map((x) => x.kind)).toEqual(["funding"])
    expect(b.alerts[0].text).toBe("HYPE funding flipped from positive to negative: now -0.00200% / h (-17.52% / year).")
    expect(evaluateAlerts(ADDRESS, groupsOf(neg), b.next).alerts).toEqual([])
  })

  it("zero funding is not a sign change", () => {
    const pos = evaluateAlerts(ADDRESS, groupsOf(), INITIAL_ALERT_STATE).next
    const zero = evaluateAlerts(ADDRESS, groupsOf(withFunding(demoPortfolio(), "HYPE", 0)), pos)
    expect(zero.alerts.filter((x) => x.kind === "funding")).toEqual([])
    // Back to the same sign as before the zero: still no flip.
    expect(evaluateAlerts(ADDRESS, groupsOf(), zero.next).alerts.filter((x) => x.kind === "funding")).toEqual([])
  })

  it("keeps state per address", () => {
    const other = "0x" + "cd".repeat(20)
    const a = evaluateAlerts(ADDRESS, groupsOf(), INITIAL_ALERT_STATE)
    const b = evaluateAlerts(other, groupsOf(), a.next)
    expect(b.alerts).toHaveLength(3)
    // Polling the first address again does not forget the second.
    const c = evaluateAlerts(ADDRESS, groupsOf(), b.next)
    expect(c.alerts).toEqual([])
    expect(evaluateAlerts(other, groupsOf(), c.next).alerts).toEqual([])
  })

  it("does not alert on an unhedged group's drift or funding", () => {
    const p = demoPortfolio()
    p.balances = p.balances.filter((b) => b.coin !== "UETH")
    const s: AlertState = INITIAL_ALERT_STATE
    expect(kinds(evaluateAlerts(ADDRESS, groupsOf(p), s))).toEqual(["drift:SOL", "liquidation:SOL"])
  })
})
