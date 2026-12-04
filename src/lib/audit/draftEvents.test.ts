import { describe, expect, it } from "vitest"
import { decide, draftHedgeFix, type Draft } from "../draft"
import { groupLegs } from "../hedge"
import { serializeAuditEvent } from "./audit"
import { isRecordableDraftEvent, toDraftAuditEvent } from "./draftEvents"

const NOW = Date.UTC(2026, 11, 4, 12)

const group = (spot: string) =>
  groupLegs(
    [
      {
        coin: "ETH",
        szi: "-0.07",
        entryPx: "1",
        positionValue: "210",
        unrealizedPnl: "0",
        leverage: { type: "cross", value: 3 },
        liquidationPx: null,
      },
    ],
    [{ coin: "UETH", total: spot, hold: "0" }],
    { ETH: { markPx: 3000, funding: 0 } },
  )[0]

const allowed = draftHedgeFix(group("0.1"), undefined, undefined, NOW) as Draft
const denied = draftHedgeFix(group("0.27"), undefined, undefined, NOW) as Draft

describe("toDraftAuditEvent", () => {
  it("maps an allowed draft to drafted with the rule id", () => {
    expect(toDraftAuditEvent({ type: "drafted", draft: allowed }, "demo")).toEqual({
      type: "draft_event",
      eventId: `${allowed.id}:drafted`,
      kind: "drafted",
      underlying: "ETH",
      market: "ETH",
      side: "sell",
      notionalUsd: allowed.notionalUsd,
      decision: "allow",
      reason: "within_caps",
      scope: "demo",
    })
  })

  it("maps a drafted event with a deny decision to one denied event with the M6 reason code", () => {
    const e = toDraftAuditEvent({ type: "drafted", draft: denied }, "live")
    expect(e).toMatchObject({ kind: "denied", decision: "deny", reason: "over_order_cap", scope: "live" })
    expect(e.eventId).toBe(`${denied.id}:denied`)
  })

  it("maps approved and rejected through unchanged, with distinct ids per kind", () => {
    const approved = toDraftAuditEvent({ type: "approved", draft: decide(allowed, "approved", NOW + 1) }, "demo")
    const rejected = toDraftAuditEvent({ type: "rejected", draft: decide(allowed, "rejected", NOW + 1) }, "demo")
    expect(approved).toMatchObject({ kind: "approved", eventId: `${allowed.id}:approved` })
    expect(rejected).toMatchObject({ kind: "rejected", eventId: `${allowed.id}:rejected` })
  })

  it("keeps the deny verdict when a denied draft is rejected", () => {
    const e = toDraftAuditEvent({ type: "rejected", draft: decide(denied, "rejected", NOW + 1) }, "demo")
    expect(e).toMatchObject({ kind: "rejected", decision: "deny", reason: "over_order_cap" })
  })

  it("always serialises under the size limit, with no free text", () => {
    for (const draft of [allowed, denied]) {
      const text = serializeAuditEvent(toDraftAuditEvent({ type: "drafted", draft }, "demo"), new Date(NOW))
      expect(new TextEncoder().encode(text).length).toBeLessThan(400)
      expect(text).not.toContain("Over the")
    }
  })
})

describe("isRecordableDraftEvent", () => {
  const ev = (kind: "drafted" | "denied" | "approved" | "rejected", over: Record<string, unknown> = {}) =>
    ({ ...toDraftAuditEvent({ type: "approved", draft: allowed }, "demo"), kind, ...over }) as Parameters<typeof isRecordableDraftEvent>[0]

  it("records approved and rejected for an allowed intent", () => {
    expect(isRecordableDraftEvent(ev("approved"), NOW)).toBe(true)
    expect(isRecordableDraftEvent(ev("rejected"), NOW)).toBe(true)
  })

  it("never records a decision for an intent M6 denied, even a dismiss", () => {
    const d = toDraftAuditEvent({ type: "rejected", draft: decide(denied, "rejected", NOW + 1) }, "demo")
    expect(isRecordableDraftEvent(d, NOW)).toBe(false)
    expect(isRecordableDraftEvent({ ...d, kind: "approved" }, NOW)).toBe(false)
  })

  it("re-runs M6 instead of trusting a claimed allow", () => {
    expect(isRecordableDraftEvent(ev("approved", { notionalUsd: 9000 }), NOW)).toBe(false)
    expect(isRecordableDraftEvent(ev("rejected", { notionalUsd: 500.01 }), NOW)).toBe(false)
    expect(isRecordableDraftEvent(ev("approved", { market: "DOGE" }), NOW)).toBe(false)
    expect(isRecordableDraftEvent(ev("approved", { reason: "over_order_cap" }), NOW)).toBe(false)
  })

  it("leaves drafted and denied events alone", () => {
    expect(isRecordableDraftEvent(toDraftAuditEvent({ type: "drafted", draft: denied }, "demo"), NOW)).toBe(true)
    expect(isRecordableDraftEvent(ev("drafted"), NOW)).toBe(true)
  })
})
