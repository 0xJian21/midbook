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
  async function call(method: string, headers: Record<string, string>, env: Record<string, string> = {}, s = store(), ip = "10.0.0.1") {
    const req = Object.assign(Readable.from([Buffer.from('{"frozen":true}')]), { method, headers, socket: { remoteAddress: ip } }) as unknown as IncomingMessage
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
