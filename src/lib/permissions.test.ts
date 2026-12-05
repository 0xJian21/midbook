import { describe, expect, it } from "vitest"
import { DEFAULT_POLICY_CONFIG } from "./policy/config"
import { cleanPermissions, DEFAULT_PERMISSIONS, parsePermissions, policyFor } from "./permissions"

describe("permissions", () => {
  it("defaults to the server caps, every server coin and the 2% drift threshold", () => {
    expect(parsePermissions(null)).toEqual(DEFAULT_PERMISSIONS)
    expect(DEFAULT_PERMISSIONS).toMatchObject({ maxOrderUsd: 500, maxDayUsd: 2000, driftPct: 2, approval: "each" })
  })

  it("can only tighten: caps clamp to the server caps, unknown coins are dropped", () => {
    const p = cleanPermissions({ maxOrderUsd: 9999, maxDayUsd: 1e9, coins: ["BTC", "DOGE", "ETH"], driftPct: 99, approval: "auto" })
    expect(p).toEqual({ maxOrderUsd: 500, maxDayUsd: 2000, coins: ["BTC", "ETH"], driftPct: 20, approval: "each" })
  })

  it("keeps the day cap at least the order cap, and reads junk as the default", () => {
    expect(cleanPermissions({ maxOrderUsd: 100, maxDayUsd: 50 }).maxDayUsd).toBe(100)
    expect(parsePermissions("{nope")).toEqual(DEFAULT_PERMISSIONS)
    expect(cleanPermissions({ maxOrderUsd: "5" }).maxOrderUsd).toBe(500)
  })

  it("narrows the M6 config the browser drafts against, keeping venues and tools", () => {
    const c = policyFor(cleanPermissions({ maxOrderUsd: 50, maxDayUsd: 200, coins: ["SOL"] }))
    expect(c).toEqual({ ...DEFAULT_POLICY_CONFIG, maxOrderUsd: 50, maxDayUsd: 200, markets: ["SOL"] })
  })
})
