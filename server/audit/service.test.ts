import { describe, expect, it } from "vitest"
import { type AuditEvent } from "../../src/lib/audit/audit.ts"
import { createAuditService } from "./service.ts"

const NOW = new Date("2026-12-05T10:00:00.000Z")
const ADDRESS = "0x1111111111111111111111111111111111111111"
const event: AuditEvent = { type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: 3.1 }

const draftOf = (eventId: string): AuditEvent => ({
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

})

describe("FIFO eviction", () => {
  const ev = (n: number): AuditEvent => ({ ...event, driftPct: n })
  const drift = async (svc: ReturnType<typeof make>) =>
    (await svc.list()).events.map((e) => (e.envelope.event as { driftPct: number }).driftPct)

  it("accepts posts past the cap, dropping the oldest first", async () => {
    const svc = make(3)
    for (let i = 1; i <= 5; i++) expect(await svc.post(ev(i))).toMatchObject({ ok: true, sequenceNumber: i })
    expect(await drift(svc)).toEqual([5, 4, 3])
    expect((await svc.list()).events.map((e) => e.sequenceNumber)).toEqual([5, 4, 3])
  })

  it("never holds more than 25 by default and never wedges", async () => {
    const svc = make()
    for (let i = 1; i <= 100; i++) {
      expect((await svc.post(ev(i))).ok).toBe(true)
      expect((await svc.list()).events.length).toBeLessThanOrEqual(25)
    }
    expect(await drift(svc)).toEqual(Array.from({ length: 25 }, (_, i) => 100 - i))
  })

  it("a duplicate evicts nothing", async () => {
    const svc = make(2)
    const d = draftOf("A-1:drafted")
    await svc.post(d)
    await svc.post(ev(1))
    for (let i = 0; i < 5; i++) expect(await svc.post(d)).toMatchObject({ ok: true, duplicate: true })
    expect((await svc.list()).events).toHaveLength(2)
  })

  it("an evicted draft is still deduped and still recorded, so token issuing and execute checks are unchanged", async () => {
    const svc = make(2)
    const first = await svc.post(draftOf("A-1:drafted"))
    await svc.post(ev(1))
    await svc.post(ev(2))
    expect((await svc.list()).events.map((e) => e.sequenceNumber)).toEqual([3, 2])
    expect(await svc.post(draftOf("A-1:drafted"))).toEqual({ ...first, duplicate: true })
    expect(await svc.recorded("A-1:drafted")).toEqual(draftOf("A-1:drafted"))
  })

  it("the dedupe index is bounded too, oldest first, and then fails closed", async () => {
    const svc = createAuditService({ now: () => NOW, maxPosts: 2, maxSeen: 2 })
    await svc.post(draftOf("A-1:drafted"))
    await svc.post(draftOf("B-1:drafted"))
    await svc.post(draftOf("C-1:drafted"))
    expect(await svc.recorded("A-1:drafted")).toBeNull()
    expect(await svc.recorded("B-1:drafted")).not.toBeNull()
    expect(await svc.recorded("C-1:drafted")).not.toBeNull()
  })
})

describe("draft_event dedupe", () => {
  const draft = draftOf

  it("returns the original result for a repeated eventId without a second record", async () => {
    const svc = make()
    const first = await svc.post(draft("ETH-1:drafted"))
    const again = await svc.post(draft("ETH-1:drafted"))
    expect(first).toMatchObject({ ok: true, sequenceNumber: 1 })
    expect(again).toEqual({ ...first, duplicate: true })
    expect((await svc.list()).events).toHaveLength(1)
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

describe("finality markers are never evicted", () => {
  const final = (id: string, kind: "denied" | "rejected"): AuditEvent => ({
    ...(draftOf(`${id}:${kind}`) as Extract<AuditEvent, { type: "draft_event" }>),
    kind,
    ...(kind === "denied" ? { decision: "deny", reason: "over_order_cap" } : {}),
  })
  const flood = async (svc: ReturnType<typeof make>, n: number) => {
    for (let i = 0; i < n; i++) expect((await svc.post(draftOf(`F-${i}:drafted`))).ok).toBe(true)
  }

  it.each(["denied", "rejected"] as const)("a %s marker survives 2000 later distinct posts, with the real bounds", async (kind) => {
    const svc = make()
    expect((await svc.post(final("DN-1", kind))).ok).toBe(true)
    await flood(svc, 2000)
    expect(await svc.recorded(`DN-1:${kind}`)).toMatchObject({ kind })
    expect((await svc.list()).events).toHaveLength(25)
    expect(await svc.post(final("DN-1", kind))).toMatchObject({ ok: true, duplicate: true })
  })

  it("still evicts non-final keys oldest first at the bound", async () => {
    const svc = createAuditService({ now: () => NOW, maxSeen: 3 })
    await flood(svc, 4)
    expect(await svc.recorded("F-0:drafted")).toBeNull()
    expect(await svc.recorded("F-1:drafted")).not.toBeNull()
    expect(await svc.recorded("F-3:drafted")).not.toBeNull()
  })

  it("seals when the pinned set is full: approvals stop counting and nothing new is recorded", async () => {
    const svc = createAuditService({ now: () => NOW, maxPinned: 2 })
    const approved = { ...(draftOf("X-1:approved") as Extract<AuditEvent, { type: "draft_event" }>), kind: "approved" as const }
    expect((await svc.post(draftOf("X-1:drafted"))).ok).toBe(true)
    expect((await svc.post(approved)).ok).toBe(true)
    expect(await svc.recorded("X-1:approved")).not.toBeNull()
    await svc.post(final("A-1", "denied"))
    await svc.post(final("B-1", "rejected"))
    expect(await svc.recorded("X-1:approved")).toBeNull()
    expect(await svc.recorded("X-1:drafted")).toBeNull()
    expect(await svc.recorded("A-1:denied")).not.toBeNull()
    expect(await svc.recorded("B-1:rejected")).not.toBeNull()
    expect(await svc.post(final("X-1", "rejected"))).toEqual({ ok: false, error: "invalid_event" })
    expect(await svc.post(draftOf("D-1:drafted"))).toEqual({ ok: false, error: "invalid_event" })
    expect(await svc.post({ ...approved, eventId: "D-1:approved" })).toEqual({ ok: false, error: "invalid_event" })
    expect(await svc.post(final("A-1", "denied"))).toMatchObject({ ok: true, duplicate: true })
  })
})
