import { describe, expect, it } from "vitest"
import type { AuditEvent } from "./audit"
import { summary } from "./summary"

const ADDRESS = "0x1111111111111111111111111111111111111111"
const policy = (decision: "allow" | "deny" | "freeze", reason: string, action = "open_hedge"): AuditEvent => ({
  type: "policy_decision",
  action,
  decision,
  reason,
})

describe("summary", () => {
  it("writes policy decisions as a sentence with the per-order cap figure", () => {
    expect(summary(policy("deny", "over_order_cap"))).toBe("Open hedge denied: over the $500 per-order cap")
  })
  it("uses the per-day cap figure and the other decisions", () => {
    expect(summary(policy("deny", "over_day_cap"))).toBe("Open hedge denied: over the $2,000 per-day cap")
    expect(summary(policy("allow", "within_caps"))).toBe("Open hedge allowed: within caps")
    expect(summary(policy("freeze", "kill_switch", "close_hedge"))).toBe("Close hedge frozen: kill switch")
  })
  it("never shows the raw action or reason codes", () => {
    expect(summary(policy("deny", "over_order_cap"))).not.toMatch(/open_hedge|over_order_cap/)
  })
  it("keeps the other event types readable", () => {
    expect(
      summary({ type: "group_detected", address: ADDRESS, underlying: "HYPE", spotNotionalUsd: 12000, perpShortNotionalUsd: 11800 }),
    ).toBe("HYPE: spot $12,000.00, perp short $11,800.00")
    expect(summary({ type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: -3.5 })).toBe("ETH drift -3.50%")
    expect(summary({ type: "explain_generated", address: ADDRESS, underlying: "ETH", source: "rules" })).toBe(
      "ETH explained (rules)",
    )
  })
  it("words an executed order", () => {
    expect(
      summary({
        type: "executed",
        intentId: "SOL-1",
        underlying: "SOL",
        market: "SOL",
        side: "buy",
        notionalUsd: 15,
        orderId: 123,
        fill: "filled",
        scope: "testnet",
      }),
    ).toBe("SOL buy $15.00, order 123 filled")
  })
})
