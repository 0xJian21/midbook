import { afterEach, describe, expect, it, vi } from "vitest"
import { FREEZE_UNKNOWN, fetchFreeze, postFreeze, readFreeze, readRefusal } from "./freeze"

afterEach(() => vi.unstubAllGlobals())
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe("readFreeze", () => {
  it("reads a valid server reply", () => {
    expect(readFreeze(200, { ok: true, frozen: false, updatedAt: "2026-01-02T00:00:00.000Z" })).toEqual({
      frozen: false,
      updatedAt: "2026-01-02T00:00:00.000Z",
      known: true,
    })
    expect(readFreeze(200, { ok: true, frozen: true, updatedAt: null })).toEqual({ frozen: true, updatedAt: null, known: true })
  })

  it.each([
    [500, { ok: false, error: "freeze_unavailable" }],
    [200, null],
    [200, { ok: true }],
    [200, { ok: true, frozen: "false" }],
    [200, { ok: false, frozen: false }],
    [403, { ok: true, frozen: false }],
  ])("fails closed on %s %j", (status, body) => {
    expect(readFreeze(status, body)).toEqual(FREEZE_UNKNOWN)
  })
})

describe("readRefusal", () => {
  it.each(["unfreeze_disabled", "unauthorized"])("reads a 403 %s", (error) => {
    expect(readRefusal(403, { ok: false, error })).toBe(error)
  })

  it.each([
    [403, { ok: false, error: "forbidden" }],
    [403, null],
    [500, { ok: false, error: "unauthorized" }],
    [200, { ok: false, error: "unauthorized" }],
  ])("is not a refusal for %s %j", (status, body) => {
    expect(readRefusal(status, body)).toBeNull()
  })
})

describe("fetchFreeze / postFreeze", () => {
  it("GETs the state", async () => {
    const f = reply(200, { ok: true, frozen: false, updatedAt: null })
    vi.stubGlobal("fetch", f)
    expect((await fetchFreeze()).frozen).toBe(false)
    expect(f).toHaveBeenCalledWith("/api/freeze", undefined)
  })

  it("POSTs { frozen } as JSON", async () => {
    const f = reply(200, { ok: true, frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" })
    vi.stubGlobal("fetch", f)
    expect((await postFreeze(true)).view.frozen).toBe(true)
    expect(f).toHaveBeenCalledWith("/api/freeze", { method: "POST", headers: { "content-type": "application/json" }, body: '{"frozen":true}' })
  })

  it("sends the admin token only as the X-Midbook-Freeze-Token header", async () => {
    const f = reply(200, { ok: true, frozen: false, updatedAt: "2026-01-02T00:00:00.000Z" })
    vi.stubGlobal("fetch", f)
    await postFreeze(false, "tok")
    expect(f).toHaveBeenCalledWith("/api/freeze", {
      method: "POST",
      headers: { "content-type": "application/json", "x-midbook-freeze-token": "tok" },
      body: '{"frozen":false}',
    })
  })

  it("reports a refused unfreeze as a refusal, not as unknown", async () => {
    vi.stubGlobal("fetch", reply(403, { ok: false, error: "unauthorized" }))
    expect((await postFreeze(false, "bad")).refusal).toBe("unauthorized")
  })

  it("reads as frozen and unknown when the server is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("network") }))
    expect(await fetchFreeze()).toEqual(FREEZE_UNKNOWN)
    expect(await postFreeze(false)).toEqual({ view: FREEZE_UNKNOWN, refusal: null })
  })
})
