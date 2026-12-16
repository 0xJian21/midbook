import type { IncomingMessage, ServerResponse } from "node:http"
import { Readable } from "node:stream"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FreezeStore } from "../execute/freeze.ts"
import type { AuditRequest } from "./audit-route.ts"
import { handleFreeze, handleFreezeHttp, resetFreezeGuardForTests } from "./freeze-route.ts"

const ok = { host: "localhost:5173", origin: "http://localhost:5173", "content-type": "application/json" }
const post = (body: string | null, over: Partial<AuditRequest> = {}): AuditRequest => ({ method: "POST", headers: ok, readBody: async () => body, ...over })
const store = (): FreezeStore & { get: ReturnType<typeof vi.fn>; set: ReturnType<typeof vi.fn> } => ({
  get: vi.fn(() => ({ frozen: false, updatedAt: null })),
  set: vi.fn((frozen: boolean) => ({ frozen, updatedAt: "2026-01-02T00:00:00.000Z" })),
})

describe("handleFreeze", () => {
  it("GET returns { ok, frozen, updatedAt }", async () => {
    expect(await handleFreeze({ method: "GET" }, store())).toEqual({ status: 200, json: { ok: true, frozen: false, updatedAt: null } })
  })

  it("POST sets the flag and returns the new state", async () => {
    const s = store()
    expect(await handleFreeze(post('{"frozen":true}'), s, () => 5)).toEqual({
      status: 200,
      json: { ok: true, frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" },
    })
    expect(s.set).toHaveBeenCalledWith(true, 5)
  })

  it.each([
    ["a cross-origin request", post('{"frozen":true}', { headers: { ...ok, origin: "http://evil.example" } }), 403, "forbidden"],
    ["a non-JSON type", post('{"frozen":true}', { headers: { ...ok, "content-type": "text/plain" } }), 415, "unsupported_media_type"],
    ["a declared body over 4 KB", post("{}", { headers: { ...ok, "content-length": "4097" } }), 413, "body_too_large"],
    ["an actual body over 4 KB", post(null), 413, "body_too_large"],
    ["bad JSON", post("{"), 400, "invalid_request"],
    ["a string flag", post('{"frozen":"true"}'), 400, "invalid_request"],
    ["a missing flag", post("{}"), 400, "invalid_request"],
    ["an extra key", post('{"frozen":true,"x":1}'), 400, "invalid_request"],
    ["an array", post("[true]"), 400, "invalid_request"],
    ["null", post("null"), 400, "invalid_request"],
    ["PUT", { method: "PUT" } as AuditRequest, 405, "method_not_allowed"],
  ])("refuses %s without changing state", async (_, r, status, error) => {
    const s = store()
    expect(await handleFreeze(r, s)).toMatchObject({ status, json: { ok: false, error } })
    expect(s.set).not.toHaveBeenCalled()
  })

  describe("unfreeze admin token", () => {
    const TOKEN = "s3cret-operator-token"
    const unfreeze = (token?: string | string[]) =>
      post('{"frozen":false}', { headers: { ...ok, ...(token === undefined ? {} : { "x-midbook-freeze-token": token }) } })

    it("refuses unfreeze with unfreeze_disabled when no token is configured", async () => {
      const s = store()
      expect(await handleFreeze(unfreeze(TOKEN), s)).toEqual({ status: 403, json: { ok: false, error: "unfreeze_disabled" } })
      expect(s.set).not.toHaveBeenCalled()
    })

    it.each([
      ["missing", undefined],
      ["empty", ""],
      ["an array", [TOKEN, TOKEN]],
      ["wrong", "wrong-token-value!!!!"],
      ["a different length", "x"],
      ["a prefix of the token", TOKEN.slice(0, -1)],
      ["the token plus more", `${TOKEN}-more`],
    ])("refuses unfreeze with unauthorized when the header is %s", async (_, sent) => {
      const s = store()
      const r = await handleFreeze(unfreeze(sent), s, undefined, TOKEN)
      expect(r).toEqual({ status: 403, json: { ok: false, error: "unauthorized" } })
      expect(JSON.stringify(r)).not.toContain(TOKEN)
      expect(s.set).not.toHaveBeenCalled()
    })

    it("unfreezes with the right token", async () => {
      const s = store()
      expect(await handleFreeze(unfreeze(TOKEN), s, () => 7, TOKEN)).toMatchObject({ status: 200, json: { ok: true, frozen: false } })
      expect(s.set).toHaveBeenCalledWith(false, 7)
    })

    it("freezing needs no token, whether or not one is configured", async () => {
      for (const adminToken of ["", TOKEN]) {
        const s = store()
        expect(await handleFreeze(post('{"frozen":true}'), s, undefined, adminToken)).toMatchObject({ status: 200, json: { frozen: true } })
        expect(s.set).toHaveBeenCalledWith(true, expect.any(Number))
      }
    })

    it("still validates the body before the token", async () => {
      expect(await handleFreeze(post('{"frozen":"no"}'), store(), undefined, TOKEN)).toMatchObject({ status: 400 })
    })
  })

  it("answers freeze_unavailable when the write fails", async () => {
    const s = store()
    s.set.mockImplementation(() => {
      throw new Error("disk")
    })
    expect(await handleFreeze(post('{"frozen":true}'), s)).toEqual({ status: 500, json: { ok: false, error: "freeze_unavailable" } })
  })
})

describe("handleFreezeHttp guard", () => {
  beforeEach(resetFreezeGuardForTests)
  async function call(method: string, headers: Record<string, string>, env: Record<string, string> = {}, s = store(), ip = "10.0.0.1", body = '{"frozen":true}') {
    const req = Object.assign(Readable.from([Buffer.from(body)]), { method, headers, socket: { remoteAddress: ip } }) as unknown as IncomingMessage
    const out = { status: 0, headers: {} as Record<string, string>, body: "" }
    const res = {
      setHeader: (k: string, v: string) => void (out.headers[k.toLowerCase()] = v),
      end: (b: string) => void (out.body = b),
      set statusCode(c: number) {
        out.status = c
      },
    } as unknown as ServerResponse
    await handleFreezeHttp(s, req, res, { env, now: () => 1000 })
    return { out, s }
  }

  it("reads the token from env, trimmed: whitespace-only means unfreeze_disabled; the right header unfreezes", async () => {
    const body = '{"frozen":false}'
    const blank = await call("POST", ok, { MIDBOOK_FREEZE_ADMIN_TOKEN: "   " }, store(), "10.0.0.3", body)
    expect(blank.out.status).toBe(403)
    expect(JSON.parse(blank.out.body)).toEqual({ ok: false, error: "unfreeze_disabled" })
    expect(blank.s.set).not.toHaveBeenCalled()
    const env = { MIDBOOK_FREEZE_ADMIN_TOKEN: "  tok-123  " }
    const wrong = await call("POST", { ...ok, "x-midbook-freeze-token": "nope" }, env, store(), "10.0.0.4", body)
    expect(JSON.parse(wrong.out.body)).toEqual({ ok: false, error: "unauthorized" })
    expect(wrong.s.set).not.toHaveBeenCalled()
    const right = await call("POST", { ...ok, "x-midbook-freeze-token": "tok-123" }, env, store(), "10.0.0.5", body)
    expect(right.out.status).toBe(200)
    expect(right.out.body).not.toContain("tok-123")
  })

  it("403s a disallowed origin on POST before reading the body or touching state", async () => {
    const { out, s } = await call("POST", { ...ok, origin: "http://evil.example" })
    expect(out.status).toBe(403)
    expect(s.set).not.toHaveBeenCalled()
  })

  it("serves GET to the same site (Sec-Fetch-Site) and POST to an allowed origin", async () => {
    expect((await call("GET", { host: ok.host, "sec-fetch-site": "same-origin" })).out.status).toBe(200)
    const post = await call("POST", ok)
    expect(post.out.status).toBe(200)
    expect(JSON.parse(post.out.body)).toMatchObject({ ok: true, frozen: true })
  })

  it("rate limits per IP with 429 and Retry-After, and a limited POST changes nothing", async () => {
    const env = { MIDBOOK_FREEZE_WRITE_RATE_LIMIT: "2" }
    await call("POST", ok, env)
    await call("POST", ok, env)
    const { out, s } = await call("POST", ok, env)
    expect(out.status).toBe(429)
    expect(JSON.parse(out.body)).toEqual({ ok: false, error: "rate_limited" })
    expect(out.headers["retry-after"]).toBeDefined()
    expect(s.set).not.toHaveBeenCalled()
    expect((await call("POST", ok, env, store(), "10.0.0.2")).out.status).toBe(200)
  })

  it("exhausting the unfreeze limit does not block Freeze, which has its own limit", async () => {
    const env = { MIDBOOK_FREEZE_ADMIN_TOKEN: "tok", MIDBOOK_UNFREEZE_RATE_LIMIT: "2", MIDBOOK_FREEZE_WRITE_RATE_LIMIT: "3" }
    const bad = { ...ok, "x-midbook-freeze-token": "wrong" }
    const off = '{"frozen":false}'
    for (let i = 0; i < 2; i++) expect((await call("POST", bad, env, store(), "10.0.0.1", off)).out.status).toBe(403)
    const limited = await call("POST", bad, env, store(), "10.0.0.1", off)
    expect(limited.out.status).toBe(429)
    expect(JSON.parse(limited.out.body)).toEqual({ ok: false, error: "rate_limited" })
    // Not even the right token gets past an exhausted unfreeze bucket.
    expect((await call("POST", { ...ok, "x-midbook-freeze-token": "tok" }, env, store(), "10.0.0.1", off)).out.status).toBe(429)
    // Freeze still works, up to its own limit.
    for (let i = 0; i < 3; i++) {
      const r = await call("POST", ok, env, store(), "10.0.0.1")
      expect(r.out.status).toBe(200)
      expect(r.s.set).toHaveBeenCalledWith(true, 1000)
    }
    expect((await call("POST", ok, env, store(), "10.0.0.1")).out.status).toBe(429)
  })

  it("malformed bodies count against the unfreeze bucket: limit+1 garbage posts get 429 and Freeze still works", async () => {
    const env = { MIDBOOK_UNFREEZE_RATE_LIMIT: "3" }
    for (const bad of ["{not json", '{"frozen":"yes"}', "[]"]) expect((await call("POST", ok, env, store(), "10.0.0.1", bad)).out.status).toBe(400)
    expect((await call("POST", ok, env, store(), "10.0.0.1", "{not json")).out.status).toBe(429)
    const r = await call("POST", ok, env, store(), "10.0.0.1")
    expect(r.out.status).toBe(200)
    expect(r.s.set).toHaveBeenCalledWith(true, 1000)
  })

  it("a flood of freezes does not use up the unfreeze bucket either", async () => {
    const env = { MIDBOOK_FREEZE_ADMIN_TOKEN: "tok", MIDBOOK_UNFREEZE_RATE_LIMIT: "1", MIDBOOK_FREEZE_WRITE_RATE_LIMIT: "2" }
    for (let i = 0; i < 3; i++) await call("POST", ok, env)
    const r = await call("POST", { ...ok, "x-midbook-freeze-token": "tok" }, env, store(), "10.0.0.1", '{"frozen":false}')
    expect(r.out.status).toBe(200)
  })

  it("Freeze defaults to a higher limit than unfreeze", async () => {
    let freezes = 0
    while (freezes < 100 && (await call("POST", ok, {}, store(), "10.0.0.1")).out.status === 200) freezes++
    let unfreezes = 0
    while (unfreezes < 100 && (await call("POST", ok, {}, store(), "10.0.0.2", '{"frozen":false}')).out.status !== 429) unfreezes++
    expect(freezes).toBe(30)
    expect(unfreezes).toBe(10)
  })

  it("a flood of GETs does not rate limit the freeze POST", async () => {
    const env = { MIDBOOK_FREEZE_RATE_LIMIT: "2" }
    const get = { host: ok.host, "sec-fetch-site": "same-origin" }
    for (let i = 0; i < 3; i++) await call("GET", get, env)
    expect((await call("GET", get, env)).out.status).toBe(429)
    expect((await call("POST", ok, env)).out.status).toBe(200)
  })

  it("Sec-Fetch-Site same-origin does not replace the allowed Origin on POST", async () => {
    const { out, s } = await call("POST", { ...ok, origin: "http://evil.example", "sec-fetch-site": "same-origin" })
    expect(out.status).toBe(403)
    expect(s.set).not.toHaveBeenCalled()
  })
})
