import { beforeEach, describe, expect, it, vi } from "vitest"
import { draftHedgeFix, type Draft, type DraftEvent } from "../draft"
import { groupLegs } from "../hedge"

const NOW = Date.UTC(2026, 11, 4, 12)
const [g] = groupLegs(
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
  [{ coin: "UETH", total: "0.1", hold: "0" }],
  { ETH: { markPx: 3000, funding: 0 } },
)
const draft = draftHedgeFix(g, undefined, undefined, NOW) as Draft
const drafted: DraftEvent = { type: "drafted", draft }

let storage: Map<string, string>
let mod: typeof import("./postEvent")
const fetchMock = vi.fn()

const okReply = (seq: number) =>
  new Response(
    JSON.stringify({
      ok: true,
      topicId: "0.0.5",
      sequenceNumber: seq,
      consensusTimestamp: null,
      ts: "2026-12-05T10:00:00.000Z",
      event: {
        type: "draft_event",
        eventId: `${draft.id}:drafted`,
        kind: "drafted",
        underlying: "ETH",
        market: "ETH",
        side: "sell",
        notionalUsd: 90,
        decision: "allow",
        reason: "within_caps",
        scope: "demo",
      },
    }),
  )

beforeEach(async () => {
  storage = new Map()
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
  })
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
  vi.resetModules()
  mod = await import("./postEvent")
})

describe("postDraftEvent", () => {
  it("posts the mapped event once and records the id and the response", async () => {
    fetchMock.mockResolvedValue(okReply(5))
    await mod.postDraftEvent(drafted, "demo")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/audit")
    expect(init.method).toBe("POST")
    expect(init.headers).toEqual({ "content-type": "application/json" })
    expect(JSON.parse(init.body)).toMatchObject({ type: "draft_event", kind: "drafted", scope: "demo" })
    expect(JSON.parse(storage.get(mod.POSTED_KEY)!)).toEqual([`${draft.id}:drafted`])
    expect(mod.getPosted().items.map((i) => i.sequenceNumber)).toEqual([5])
  })

  it("does not post the same event twice (double invocation, repeat, reload)", async () => {
    fetchMock.mockResolvedValue(okReply(5))
    await Promise.all([mod.postDraftEvent(drafted, "demo"), mod.postDraftEvent(drafted, "demo")])
    await mod.postDraftEvent(drafted, "demo")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // A fresh module (page reload) still has the id in storage.
    vi.resetModules()
    const reloaded = await import("./postEvent")
    await reloaded.postDraftEvent(drafted, "demo")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("does not mark failures as posted, so a later genuine event may retry", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }))
    await mod.postDraftEvent(drafted, "demo")
    expect(mod.getPosted()).toEqual({ items: [], failed: true })
    expect(storage.has(mod.POSTED_KEY)).toBe(false)
    fetchMock.mockResolvedValueOnce(okReply(6))
    await mod.postDraftEvent(drafted, "demo")
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(mod.getPosted().failed).toBe(false)
  })

  it("treats a network error or a malformed reply as a failure", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"))
    await mod.postDraftEvent(drafted, "demo")
    expect(mod.getPosted().failed).toBe(true)
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, sequenceNumber: "x" })))
    await mod.postDraftEvent(drafted, "demo")
    expect(mod.getPosted().items).toEqual([])
    expect(storage.has(mod.POSTED_KEY)).toBe(false)
  })

  it("does not duplicate a panel item when the server answers a duplicate", async () => {
    fetchMock.mockResolvedValue(okReply(5))
    await mod.postDraftEvent(drafted, "demo")
    storage.clear()
    await mod.postDraftEvent(drafted, "demo")
    expect(mod.getPosted().items).toHaveLength(1)
  })
})

describe("approval token", () => {
  const TOKEN = "f".repeat(64)
  const approvedEvent: DraftEvent = { type: "approved", draft: { ...draft, status: "approved", decidedAt: NOW } }
  const withToken = () =>
    new Response(JSON.stringify({ ...(okBody(5)), approvalToken: TOKEN }))
  const okBody = (seq: number) => ({
    ok: true,
    topicId: "0.0.5",
    sequenceNumber: seq,
    consensusTimestamp: null,
    ts: "2026-12-05T10:00:00.000Z",
    event: {
      type: "draft_event",
      eventId: `${draft.id}:drafted`,
      kind: "drafted",
      underlying: "ETH",
      market: "ETH",
      side: "sell",
      notionalUsd: 90,
      decision: "allow",
      reason: "within_caps",
      scope: "demo",
    },
  })

  it("keeps the token in memory only and sends it as a header on approve, never in the body", async () => {
    fetchMock.mockResolvedValueOnce(withToken())
    await mod.postDraftEvent(drafted, "demo")
    expect(mod.approvalLost(draft.id)).toBe(false)
    expect([...storage.values()].join()).not.toContain(TOKEN)
    fetchMock.mockResolvedValueOnce(okReply(6))
    await mod.postDraftEvent(approvedEvent, "demo")
    const [, init] = fetchMock.mock.calls[1]
    expect(init.headers).toEqual({ "content-type": "application/json", "x-midbook-approval": TOKEN })
    expect(init.body).not.toContain(TOKEN)
    // Used: the token is gone.
    expect(mod.approvalLost(draft.id)).toBe(true)
  })

  it("is lost when the drafted post failed or the page reloaded", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 503 }))
    await mod.postDraftEvent(drafted, "demo")
    expect(mod.approvalLost(draft.id)).toBe(true)
    fetchMock.mockResolvedValueOnce(withToken())
    await mod.postDraftEvent(drafted, "demo")
    vi.resetModules()
    expect((await import("./postEvent")).approvalLost(draft.id)).toBe(true)
  })

  it("renews a refused (expired) token through the drafted post, then approves once more", async () => {
    const FRESH = "e".repeat(64)
    fetchMock.mockResolvedValueOnce(withToken())
    await mod.postDraftEvent(drafted, "demo")
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: "approval_token_invalid" }), { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...okBody(5), approvalToken: FRESH })))
      .mockResolvedValueOnce(okReply(6))
    await mod.postDraftEvent(approvedEvent, "demo")
    const calls = fetchMock.mock.calls.slice(1).map(([, init]) => [JSON.parse(init.body).kind, init.headers["x-midbook-approval"]])
    expect(calls).toEqual([["approved", TOKEN], ["drafted", TOKEN], ["approved", FRESH]])
    expect(mod.approvalRecorded(draft.id)).toBe(true)
    expect(mod.getPosted().failed).toBe(false)
  })

  it("is dropped by a rejection", async () => {
    fetchMock.mockResolvedValueOnce(withToken())
    await mod.postDraftEvent(drafted, "demo")
    fetchMock.mockResolvedValueOnce(okReply(6))
    await mod.postDraftEvent({ type: "rejected", draft: { ...draft, status: "rejected", decidedAt: NOW } }, "demo")
    expect(mod.approvalLost(draft.id)).toBe(true)
  })

  it("lists each held token as a session key, never the token, and revoke rejects the intent", async () => {
    fetchMock.mockResolvedValueOnce(withToken())
    await mod.postDraftEvent(drafted, "demo")
    const [key] = mod.getSessionKeys()
    expect(key).toMatchObject({ id: draft.id, scope: "demo", draft: { market: draft.market, size: draft.size } })
    expect(key.expiresAt - key.issuedAt).toBe(10 * 60_000)
    expect(JSON.stringify(mod.getSessionKeys())).not.toContain(TOKEN)
    fetchMock.mockResolvedValueOnce(okReply(6))
    await mod.revokeSessionKey(draft.id)
    expect(mod.getSessionKeys()).toEqual([])
    expect(mod.approvalLost(draft.id)).toBe(true)
    const [, init] = fetchMock.mock.calls[1]
    expect(JSON.parse(init.body)).toMatchObject({ kind: "rejected" })
    expect(init.headers).toEqual({ "content-type": "application/json" })
  })
})

describe("loadPostedIds", () => {
  it("treats corrupt storage as empty and keeps only valid, bounded ids", () => {
    for (const bad of ["not json", "{}", "42", "null"]) {
      storage.set(mod.POSTED_KEY, bad)
      expect(mod.loadPostedIds()).toEqual([])
    }
    const many = Array.from({ length: mod.MAX_POSTED_IDS + 50 }, (_, i) => `id-${i}:drafted`)
    storage.set(mod.POSTED_KEY, JSON.stringify([...many, 5, "bad\nid", { a: 1 }]))
    const ids = mod.loadPostedIds()
    expect(ids).toHaveLength(mod.MAX_POSTED_IDS)
    expect(ids.at(-1)).toBe("id-249:drafted")
  })
})
