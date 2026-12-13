import { describe, expect, it } from "vitest"
import { type AuditEvent } from "../../src/lib/audit/audit.ts"
import { createAuditService } from "./service.ts"

const NOW = new Date("2026-12-05T10:00:00.000Z")
const ADDRESS = "0x1111111111111111111111111111111111111111"
const event: AuditEvent = { type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: 3.1 }

const make = (maxPosts?: number) => createAuditService({ now: () => NOW, maxPosts })

describe("post", () => {
  it("records the event under the next sequence number", async () => {
    const svc = make()
    expect(await svc.post(event)).toEqual({ ok: true, sequenceNumber: 1, ts: NOW.toISOString(), event })
    expect(await svc.post(event)).toMatchObject({ ok: true, sequenceNumber: 2 })
  })

  it("rejects an invalid event and records nothing", async () => {
    const svc = make()
    expect(await svc.post({ ...event, underlying: "bad;text" })).toEqual({ ok: false, error: "invalid_event" })
    expect((await svc.list()).events).toEqual([])
  })

  it("rejects an event over the size limit", async () => {
    const svc = make()
    const big = { type: "executed", intentId: "ETH-1", underlying: "ETH", market: "ETH", side: "sell", notionalUsd: 1, orderId: 1, fill: "x".repeat(2000), scope: "testnet" } as unknown as AuditEvent
    const r = await svc.post(big)
    expect(r.ok).toBe(false)
  })

  it("stops after the per-process post cap", async () => {
    const svc = make(2)
    expect((await svc.post(event)).ok).toBe(true)
    expect((await svc.post(event)).ok).toBe(true)
    expect(await svc.post(event)).toEqual({ ok: false, error: "post_cap_reached" })
  })
})

describe("draft_event dedupe", () => {
  const draft = (eventId: string): AuditEvent => ({
    type: "draft_event",
    eventId,
    kind: "drafted",
    underlying: "ETH",
    market: "ETH",
    side: "sell",
    notionalUsd: 90,
    decision: "allow",
    reason: "within_caps",
    scope: "demo",
  })

  it("returns the original result for a repeated eventId without a second record", async () => {
    const svc = make()
    const first = await svc.post(draft("ETH-1:drafted"))
    const again = await svc.post(draft("ETH-1:drafted"))
    expect(first).toMatchObject({ ok: true, sequenceNumber: 1 })
    expect(again).toEqual({ ...first, duplicate: true })
    expect((await svc.list()).events).toHaveLength(1)
  })

  it("does not use the cap for duplicates, and still enforces it for new ids", async () => {
    const svc = make(2)
    await svc.post(draft("A-1:drafted"))
    for (let i = 0; i < 5; i++) expect((await svc.post(draft("A-1:drafted"))).ok).toBe(true)
    expect((await svc.post(draft("B-1:drafted"))).ok).toBe(true)
    expect(await svc.post(draft("C-1:drafted"))).toEqual({ ok: false, error: "post_cap_reached" })
    expect(await svc.post(draft("A-1:drafted"))).toMatchObject({ ok: true, duplicate: true })
  })

  it("does not dedupe other event types", async () => {
    const svc = make()
    await svc.post(event)
    await svc.post(event)
    expect((await svc.list()).events).toHaveLength(2)
  })
})

describe("list", () => {
  it("is empty at first, then newest first", async () => {
    const svc = make()
    expect(await svc.list()).toEqual({ configured: true, events: [] })
    await svc.post(event)
    await svc.post({ ...event, driftPct: 4 })
    const { events } = await svc.list()
    expect(events.map((e) => e.sequenceNumber)).toEqual([2, 1])
    expect(events[1].envelope).toEqual({ v: 1, ts: NOW.toISOString(), event })
  })
})

describe("recorded", () => {
  const approved: AuditEvent = {
    type: "draft_event",
    eventId: "SOL-1764928800000:approved",
    kind: "approved",
    underlying: "SOL",
    market: "SOL",
    side: "sell",
    notionalUsd: 15,
    decision: "allow",
    reason: "within_caps",
    scope: "demo",
  }

  it("returns a draft event this process recorded, and null for one it did not", async () => {
    const s = make()
    expect(await s.recorded(approved.eventId)).toBeNull()
    await s.post(approved)
    expect(await s.recorded(approved.eventId)).toEqual(approved)
    expect(await s.recorded("SOL-1764928800000:denied")).toBeNull()
  })
})
