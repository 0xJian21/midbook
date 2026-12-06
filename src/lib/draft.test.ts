import { describe, expect, it, vi } from "vitest"
import {
  decide,
  decideAndEmit,
  describeDraft,
  draftHedgeFix,
  reasonLabel,
  ruleLine,
  type DraftEvent,
} from "./draft"
import { INTENT_ID_RE } from "./audit/audit"
import { groupLegs, type HedgeGroup } from "./hedge"
import { DEFAULT_POLICY_CONFIG } from "./policy/config"
import { INITIAL_POLICY_STATE, type PolicyState } from "./policy/policy"
import draftSource from "./draft.ts?raw"
import cardSource from "../DraftCard.tsx?raw"

const NOW = Date.UTC(2026, 11, 4, 12)

// A hedge group built the way the console builds it: spot token total, perp short size, mark.
function group(opts: { coin?: string; spot: string; short: string; mark: number; szDecimals?: number }): HedgeGroup {
  const coin = opts.coin ?? "ETH"
  const [g] = groupLegs(
    [
      {
        coin,
        szi: `-${opts.short}`,
        entryPx: "1",
        positionValue: String(Number(opts.short) * opts.mark),
        unrealizedPnl: "0",
        leverage: { type: "cross", value: 3 },
        liquidationPx: null,
      },
    ],
    [{ coin: coin === "ETH" ? "UETH" : coin, total: opts.spot, hold: "0" }],
    { [coin]: { markPx: opts.mark, funding: 0, szDecimals: opts.szDecimals } },
  )
  return g
}

const draftOf = (g: HedgeGroup, state?: PolicyState) => {
  const d = draftHedgeFix(g, undefined, state, NOW)
  if (!d) throw new Error("expected a draft")
  return d
}

// Spot 10 ETH, perp short 7 ETH at $3000: drift +30%, fix = sell 3 ETH = $9,000.
const under = () => group({ spot: "10", short: "7", mark: 3000, szDecimals: 4 })
// Small: spot 0.1, short 0.07 at $3000: sell 0.03 ETH = $90, inside the caps.
const small = () => group({ spot: "0.1", short: "0.07", mark: 3000, szDecimals: 4 })

const T2 = Date.UTC(2026, 11, 4, 13)

describe("draftHedgeFix intent id", () => {
  // Interrogate finding 3: a clock id (`ETH-<ms>`) could be guessed and its drafted event posted
  // first by someone else, who would then hold the approval token.
  it("is the underlying plus a random suffix, not the clock, and valid for the audit schema", () => {
    const ids = new Set(Array.from({ length: 50 }, () => draftOf(small()).id))
    expect(ids.size).toBe(50)
    for (const id of ids) {
      expect(id).toMatch(INTENT_ID_RE)
      expect(id).toMatch(/^ETH-/)
      expect(id).not.toContain(String(NOW))
    }
  })
})

describe("draftHedgeFix size and side", () => {
  it("sells the missing perp size when under-hedged, and drift after is about 0", () => {
    const d = draftOf(under())
    expect(d.side).toBe("sell")
    expect(d.size).toBe(3)
    expect(d.market).toBe("ETH")
    expect(d.underlying).toBe("ETH")
    expect(d.notionalUsd).toBe(9000)
    expect(d.driftBefore).toBeCloseTo(30)
    expect(d.driftAfter).toBeCloseTo(0)
    expect(d.status).toBe("drafted")
    expect(d.createdAt).toBe(NOW)
  })

  it("buys back the excess (reduce-only) when over-hedged", () => {
    const d = draftOf(group({ spot: "7", short: "10", mark: 100, szDecimals: 4 }))
    expect(d.side).toBe("buy")
    expect(d.size).toBe(3)
    expect(d.notionalUsd).toBe(300)
    expect(d.driftBefore).toBeCloseTo(-42.857, 2)
    expect(d.driftAfter).toBeCloseTo(0)
  })

  it("rounds to szDecimals 2 and the drift after comes from the rounded size", () => {
    const d = draftOf(group({ spot: "1.2349", short: "1", mark: 100, szDecimals: 2 }))
    expect(d.size).toBe(0.23)
    expect(d.notionalUsd).toBeCloseTo(23)
    // (123.49 - 123) / 123.49
    expect(d.driftAfter).toBeCloseTo(0.3968, 3)
    expect(d.driftAfter).not.toBe(0)
  })

  it("rounds to szDecimals 0", () => {
    const d = draftOf(group({ spot: "10.4", short: "7", mark: 100, szDecimals: 0 }))
    expect(d.size).toBe(3)
    // (1040 - 1000) / 1040
    expect(d.driftAfter).toBeCloseTo(3.846, 2)
  })

  it("rounds a buy to szDecimals too", () => {
    const d = draftOf(group({ spot: "7", short: "10.4", mark: 100, szDecimals: 0 }))
    expect(d.side).toBe("buy")
    expect(d.size).toBe(3)
  })

  it("falls back to 4 decimals when the market has no szDecimals", () => {
    const d = draftOf(group({ spot: "1.234567", short: "1", mark: 100 }))
    expect(d.size).toBe(0.2346)
  })

  it("has no float noise in the size", () => {
    expect(draftOf(small()).size).toBe(0.03)
  })
})

describe("draftHedgeFix returns null", () => {
  it("when the group is not hedged", () => {
    const g = groupLegs([], [{ coin: "UETH", total: "10", hold: "0" }], { ETH: { markPx: 3000, funding: 0 } })[0]
    expect(g.hedged).toBe(false)
    // Spot with no perp short yet: the fix opens the short for the whole balance.
    const d = draftHedgeFix(g, undefined, undefined, NOW)!
    expect(d).toMatchObject({ side: "sell", size: 10, driftBefore: 100, driftAfter: 0 })
    expect(draftHedgeFix(g, undefined, undefined, NOW, 300)).toMatchObject({ side: "sell", size: 0.1, notionalUsd: 300 })
  })
  it("when drift is null", () => {
    expect(draftHedgeFix({ ...under(), drift: null }, undefined, undefined, NOW)).toBeNull()
  })
  it("when there is no mark", () => {
    expect(draftHedgeFix({ ...under(), mark: null }, undefined, undefined, NOW)).toBeNull()
  })
  it("when the data is NaN or infinite", () => {
    const g = under()
    expect(draftHedgeFix({ ...g, mark: NaN }, undefined, undefined, NOW)).toBeNull()
    expect(draftHedgeFix({ ...g, mark: Infinity }, undefined, undefined, NOW)).toBeNull()
    expect(draftHedgeFix({ ...g, spot: { coin: "UETH", total: "abc", hold: "0" } }, undefined, undefined, NOW)).toBeNull()
    expect(draftHedgeFix({ ...g, perp: { ...g.perp!, szi: "NaN" } }, undefined, undefined, NOW)).toBeNull()
  })
  it("when there is no spot leg", () => {
    expect(draftHedgeFix({ ...under(), spot: undefined }, undefined, undefined, NOW)).toBeNull()
  })
  it("when the group is exactly hedged", () => {
    expect(draftHedgeFix(group({ spot: "10", short: "10", mark: 3000 }), undefined, undefined, NOW)).toBeNull()
  })
  it("when the size rounds to 0", () => {
    expect(draftHedgeFix(group({ spot: "10.00001", short: "10", mark: 3000 }), undefined, undefined, NOW)).toBeNull()
    expect(draftHedgeFix(group({ spot: "10.4", short: "10", mark: 3000, szDecimals: 0 }), undefined, undefined, NOW)).toBeNull()
  })
})

describe("draftHedgeFix policy", () => {
  it("allows an order inside the caps with rule within_caps", () => {
    const d = draftOf(small())
    expect(d.decision).toEqual({ kind: "allow", rule: "within_caps" })
    expect(ruleLine(d.decision)).toBe("Allowed by: within caps ($500 per order, $2,000 per day)")
  })
  it("uses the config values in the rule line", () => {
    const config = { ...DEFAULT_POLICY_CONFIG, maxOrderUsd: 1500, maxDayUsd: 10000 }
    const d = draftHedgeFix(small(), config, undefined, NOW)!
    expect(ruleLine(d.decision, config)).toBe("Allowed by: within caps ($1,500 per order, $10,000 per day)")
  })
  it("denies over the per-order cap and keeps M6's message", () => {
    const d = draftOf(under())
    expect(d.decision.kind).toBe("deny")
    if (d.decision.kind === "deny") {
      expect(d.decision.reason).toBe("over_order_cap")
      expect(d.decision.message).toMatch(/^No action taken: /)
      expect(ruleLine(d.decision)).toBe("Over the per-order cap of $500.00, so Midbook won't put this intent up for approval.")
    }
  })
  it("denies over the day cap when the state already holds $1,800", () => {
    const state: PolicyState = { day: "2026-12-04", dayNotionalUsd: 1800, frozen: false }
    const d = draftOf(group({ spot: "0.2", short: "0.1", mark: 3000, szDecimals: 4 }), state) // $300
    expect(d.decision).toMatchObject({ kind: "deny", reason: "over_day_cap" })
  })
  it("denies a market that is not on the allowlist", () => {
    const d = draftOf(group({ coin: "DOGE", spot: "100", short: "50", mark: 0.2 }))
    expect(d.decision).toMatchObject({ kind: "deny", reason: "market_not_allowed" })
  })
  it("denies when the policy state is frozen", () => {
    const d = draftOf(small(), { ...INITIAL_POLICY_STATE, frozen: true })
    expect(d.decision).toMatchObject({ kind: "deny", reason: "frozen" })
  })
  it("does not change the caller's policy state (nothing counts against the day cap)", () => {
    const state: PolicyState = Object.freeze({ day: "2026-12-04", dayNotionalUsd: 100, frozen: false })
    draftOf(small(), state)
    expect(state).toEqual({ day: "2026-12-04", dayNotionalUsd: 100, frozen: false })
  })
})

describe("ruleLine for other denies", () => {
  it("frames the day cap with the config value and no approval promise", () => {
    const state: PolicyState = { day: "2026-12-04", dayNotionalUsd: 1800, frozen: false }
    const d = draftOf(group({ spot: "0.2", short: "0.1", mark: 3000, szDecimals: 4 }), state)
    expect(ruleLine(d.decision)).toBe("Over the per-day cap of $2,000.00, so Midbook won't put this intent up for approval.")
  })
  it("strips the approval sentence from other denies", () => {
    const d = draftOf(group({ coin: "DOGE", spot: "100", short: "50", mark: 0.2 }))
    expect(d.decision.kind === "deny" && d.decision.message).toContain("explicit human approval")
    expect(ruleLine(d.decision)).not.toContain("explicit human approval")
    expect(ruleLine(d.decision)).toMatch(/^No action taken: /)
  })
})

describe("reasonLabel", () => {
  it("labels the M6 codes from the config caps", () => {
    expect(reasonLabel("within_caps")).toBe("within caps")
    expect(reasonLabel("over_order_cap")).toBe("over the $500 per-order cap")
    expect(reasonLabel("over_day_cap")).toBe("over the $2,000 per-day cap")
    const config = { ...DEFAULT_POLICY_CONFIG, maxOrderUsd: 1500, maxDayUsd: 10000 }
    expect(reasonLabel("over_order_cap", config)).toBe("over the $1,500 per-order cap")
    expect(reasonLabel("over_day_cap", config)).toBe("over the $10,000 per-day cap")
  })
  it("turns underscores into spaces for any other code", () => {
    expect(reasonLabel("market_not_allowed")).toBe("market not allowed")
    expect(reasonLabel("frozen")).toBe("frozen")
  })
  it("is the wording ruleLine uses for within caps", () => {
    const d = draftOf(small())
    expect(ruleLine(d.decision)).toContain(reasonLabel("within_caps"))
  })
})

describe("decidedAt", () => {
  it("is set on a real decision and absent otherwise", () => {
    const d = draftOf(small())
    expect(d).not.toHaveProperty("decidedAt")
    expect(decide(d, "approved", T2).decidedAt).toBe(T2)
    expect(decide(d, "rejected", T2).decidedAt).toBe(T2)
    const denied = draftOf(under())
    expect(decide(denied, "approved", T2)).toBe(denied)
    const done = decide(d, "approved", T2)
    expect(decide(done, "rejected", T2 + 1)).toBe(done)
  })
})

describe("decide", () => {
  it("approves a drafted, allowed draft", () => {
    expect(decide(draftOf(small()), "approved", T2).status).toBe("approved")
  })
  it("rejects a drafted, allowed draft", () => {
    expect(decide(draftOf(small()), "rejected", T2).status).toBe("rejected")
  })
  it("never approves or rejects a denied draft: M6 already decided", () => {
    const d = draftOf(under())
    for (const to of ["approved", "rejected"] as const) {
      expect(decide(d, to, T2)).toBe(d)
      expect(decide(d, to, T2).status).toBe("drafted")
    }
  })
  it("leaves approved and rejected drafts alone", () => {
    const approved = decide(draftOf(small()), "approved", T2)
    const rejected = decide(draftOf(small()), "rejected", T2)
    for (const next of ["approved", "rejected"] as const) {
      expect(decide(approved, next, T2)).toBe(approved)
      expect(decide(rejected, next, T2)).toBe(rejected)
    }
  })
  it("does not mutate its input", () => {
    const d = Object.freeze(draftOf(small()))
    const copy = structuredClone(d)
    const next = decide(d, "approved", T2)
    expect(d).toEqual(copy)
    expect(next).not.toBe(d)
  })
})

describe("describeDraft", () => {
  it("is one readable line", () => {
    expect(describeDraft(draftOf(under()))).toBe(
      "Sell 3 ETH perp, about $9,000.00, to cut drift from +30.00% to 0.00%",
    )
  })
  it("says reduce-only for a buy", () => {
    const d = draftOf(group({ spot: "7", short: "10", mark: 100 }))
    expect(describeDraft(d)).toBe("Buy 3 ETH perp (reduce-only), about $300.00, to cut drift from -42.86% to 0.00%")
  })
  it("shows a rounding remainder, not a faked 0.00%", () => {
    const d = draftOf(group({ spot: "1.2349", short: "1", mark: 100, szDecimals: 2 }))
    expect(describeDraft(d)).toContain("to +0.40%")
  })
})

describe("decideAndEmit (the M8 hook point)", () => {
  it("emits one event when the decision changes the draft", () => {
    const events: DraftEvent[] = []
    const next = decideAndEmit(draftOf(small()), "approved", T2, (e) => events.push(e))
    expect(events).toEqual([{ type: "approved", draft: next }])
  })
  it("emits nothing when the draft is unchanged", () => {
    const onEvent = vi.fn()
    decideAndEmit(draftOf(under()), "approved", T2, onEvent)
    decideAndEmit(decide(draftOf(small()), "rejected", T2), "approved", T2, onEvent)
    expect(onEvent).not.toHaveBeenCalled()
  })
  it("works with no handler", () => {
    expect(decideAndEmit(draftOf(small()), "rejected", T2).status).toBe("rejected")
  })
})

describe("nothing calls the exchange", () => {
  it("makes zero fetch calls to draft, approve and reject", () => {
    const spy = vi.fn(() => {
      throw new Error("fetch must not be called")
    })
    vi.stubGlobal("fetch", spy)
    try {
      const d = draftOf(small())
      decideAndEmit(d, "approved", T2)
      decideAndEmit(draftOf(small()), "rejected", T2)
      describeDraft(d)
      expect(spy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("the draft logic and card import no network, order, wallet or signing code", () => {
    const banned = [
      /\bfetch\b/,
      /XMLHttpRequest|WebSocket|sendBeacon/,
      /\/exchange/,
      /from\s+["'][^"']*hyperliquid["']/,
      /wallet/i,
      /\bsign(ing|ature|er|Typed\w*)?\b/i,
      /private\s*key|seed|mnemonic|secret/i,
    ]
    for (const [file, text] of [
      ["src/lib/draft.ts", draftSource],
      ["src/DraftCard.tsx", cardSource],
    ]) {
      for (const re of banned) expect(text, `${file} matches ${re}`).not.toMatch(re)
    }
  })
})

describe("draftHedgeFix at a fixed notional (the testnet order size)", () => {
  it("sizes the fix to the notional, keeps the side and still runs M6", () => {
    const g = group({ coin: "SOL", spot: "103", short: "100", mark: 100, szDecimals: 2 })
    const d = draftHedgeFix(g, undefined, undefined, NOW, 15)
    expect(d).toMatchObject({ side: "sell", size: 0.15, notionalUsd: 15, decision: { kind: "allow" } })
    expect(draftHedgeFix(g, undefined, undefined, NOW, 900)?.decision).toMatchObject({ kind: "deny", reason: "over_order_cap" })
  })
})
