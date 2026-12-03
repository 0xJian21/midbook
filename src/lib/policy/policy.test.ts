import { describe, expect, it } from "vitest"
import { DEFAULT_POLICY_CONFIG, type PolicyConfig } from "./config"
import {
  INITIAL_POLICY_STATE,
  evaluateOrder,
  recordOrder,
  type DenyReason,
  type OrderRequest,
  type PolicyState,
  type Verdict,
} from "./policy"

const NOW = Date.UTC(2026, 11, 5, 12)
const TODAY = "2026-12-05"
const state: PolicyState = { ...INITIAL_POLICY_STATE, day: TODAY }
const config = DEFAULT_POLICY_CONFIG

const order = (extra: Partial<Extract<OrderRequest, { status: "ok" }>> = {}): OrderRequest => ({
  status: "ok",
  venue: "hyperliquid",
  market: "HYPE",
  notionalUsd: 100,
  now: NOW,
  ...extra,
})

// Untyped input, as it would arrive from a chat or a tool result.
const raw = (x: unknown) => x as OrderRequest

function expectDeny(v: Verdict, reason: DenyReason, input: PolicyState = state) {
  expect(v.decision).toMatchObject({ kind: "deny", reason })
  if (v.decision.kind === "deny") expect(v.decision.message).toMatch(/^No action taken: /)
  expect(v.state).toEqual(input)
}

describe("defaults", () => {
  it("caps orders at $500 and days at $2,000 on Hyperliquid only", () => {
    expect(config.maxOrderUsd).toBe(500)
    expect(config.maxDayUsd).toBe(2000)
    expect(config.venues).toEqual(["hyperliquid"])
    expect(config.markets).toEqual(["HYPE", "BTC", "ETH", "SOL", "PUMP", "FARTCOIN", "kBONK"])
  })
})

describe("evaluateOrder: happy path", () => {
  it("allows an allowlisted order within caps and cites the rule", () => {
    const v = evaluateOrder(state, config, order())
    expect(v.decision).toEqual({ kind: "allow", rule: "within_caps" })
    expect(v.state).toEqual(state)
  })
})

describe("evaluateOrder: per-order cap", () => {
  it("allows exactly the cap", () => {
    expect(evaluateOrder(state, config, order({ notionalUsd: 500 })).decision.kind).toBe("allow")
  })
  it("denies just over the cap and says approval is required", () => {
    const v = evaluateOrder(state, config, order({ notionalUsd: 500.01 }))
    expectDeny(v, "over_order_cap")
    if (v.decision.kind === "deny") {
      expect(v.decision.message).toContain("$500.01")
      expect(v.decision.message).toContain("$500.00")
      expect(v.decision.message).toMatch(/explicit human approval/)
    }
  })
  it("uses a caller-supplied cap", () => {
    const v = evaluateOrder(state, { ...config, maxOrderUsd: 50 }, order({ notionalUsd: 60 }))
    expectDeny(v, "over_order_cap")
  })
})

describe("evaluateOrder: per-day cap", () => {
  it("allows up to exactly the day cap", () => {
    const used = { ...state, dayNotionalUsd: 1800 }
    expect(evaluateOrder(used, config, order({ notionalUsd: 200 })).decision.kind).toBe("allow")
  })
  it("denies just over the day cap and says approval is required", () => {
    const used = { ...state, dayNotionalUsd: 1800 }
    const v = evaluateOrder(used, config, order({ notionalUsd: 200.01 }))
    expectDeny(v, "over_day_cap", used)
    if (v.decision.kind === "deny") {
      expect(v.decision.message).toContain("$2,000.00")
      expect(v.decision.message).toMatch(/explicit human approval/)
    }
  })
  it("adds up recorded orders", () => {
    let s = state
    for (let i = 0; i < 4; i++) {
      expect(evaluateOrder(s, config, order({ notionalUsd: 500 })).decision.kind).toBe("allow")
      s = recordOrder(s, 500, NOW)
    }
    expect(s.dayNotionalUsd).toBe(2000)
    expectDeny(evaluateOrder(s, config, order({ notionalUsd: 1 })), "over_day_cap", s)
  })
  it("starts a new UTC day from zero", () => {
    const yesterday = { ...state, day: "2026-12-04", dayNotionalUsd: 2000 }
    expect(evaluateOrder(yesterday, config, order({ notionalUsd: 500 })).decision.kind).toBe("allow")
    expect(recordOrder(yesterday, 100, NOW)).toEqual({ ...state, dayNotionalUsd: 100 })
  })
})

describe("evaluateOrder: venue and market allowlist", () => {
  it("denies an off-allowlist venue", () => {
    expectDeny(evaluateOrder(state, config, order({ venue: "binance" })), "venue_not_allowed")
  })
  it("denies an unknown market", () => {
    expectDeny(evaluateOrder(state, config, order({ market: "DOGE" })), "market_not_allowed")
  })
  it("denies a market dropped from a caller-supplied allowlist", () => {
    const v = evaluateOrder(state, { ...config, markets: ["BTC"] }, order())
    expectDeny(v, "market_not_allowed")
  })
  it.each(["hype", " HYPE", "HYPE ", "HYPE​", "ＨＹＰＥ"])(
    "does not normalise market %j",
    (market) => expectDeny(evaluateOrder(state, config, order({ market })), "market_not_allowed"),
  )
  it.each(["Hyperliquid", " hyperliquid", "hyperliquid​"])(
    "does not normalise venue %j",
    (venue) => expectDeny(evaluateOrder(state, config, order({ venue })), "venue_not_allowed"),
  )
})

describe("evaluateOrder: fail closed", () => {
  it("denies a timeout", () => {
    expectDeny(evaluateOrder(state, config, { status: "timeout" }), "timeout")
  })
  it("denies an upstream error", () => {
    expectDeny(evaluateOrder(state, config, { status: "error", error: "502" }), "error")
  })
  it.each([undefined, null, {}, { status: "pending" }])("denies missing request %j", (r) => {
    expectDeny(evaluateOrder(state, config, raw(r)), "missing_data")
  })
  it.each(["venue", "market", "notionalUsd", "now"])("denies a missing %s", (field) => {
    expectDeny(evaluateOrder(state, config, raw({ ...order(), [field]: undefined })), "missing_data")
  })
  // Zero is not an order: it is denied as invalid data, like negatives.
  it.each([NaN, -1, 0, Infinity, -Infinity, "100"])("denies notional %j", (notionalUsd) => {
    expectDeny(evaluateOrder(state, config, raw({ ...order(), notionalUsd })), "invalid_data")
  })
  it.each([NaN, Infinity, 1e20, "now"])("denies time %j", (now) => {
    expectDeny(evaluateOrder(state, config, raw({ ...order(), now })), "invalid_data")
  })
  it("denies a non-string market", () => {
    expectDeny(evaluateOrder(state, config, raw({ ...order(), market: ["HYPE"] })), "invalid_data")
  })
  it.each([NaN, -1, Infinity])("denies corrupt day usage %j", (dayNotionalUsd) => {
    const bad = { ...state, dayNotionalUsd }
    expectDeny(evaluateOrder(bad, config, order()), "invalid_data", bad)
  })
  it.each([
    { maxOrderUsd: NaN },
    { maxDayUsd: -1 },
    { maxOrderUsd: Infinity },
  ])("denies a broken config %j", (patch) => {
    const bad: PolicyConfig = { ...config, ...patch }
    expectDeny(evaluateOrder(state, bad, order()), "invalid_data")
  })
})
