import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ExecuteReply } from "../../src/lib/execute.ts"
import type { AuditRequest } from "./audit-route.ts"
import { marketableOrder } from "../hl/exchange.ts"
import type { IncomingMessage, ServerResponse } from "node:http"
import { Readable } from "node:stream"
import type { ExecuteDeps } from "../execute/execute.ts"
import { handleExecute, handleExecuteHttp, handleExecutePreview, handleExecutePreviewHttp, resetExecuteGuardForTests } from "./execute-route.ts"

const ok = { host: "localhost:5173", origin: "http://localhost:5173", "content-type": "application/json" }
const req = (over: Partial<AuditRequest> = {}, body: string | null = '{"a":1}'): AuditRequest => ({
  method: "POST",
  headers: ok,
  readBody: async () => body,
  ...over,
})
const on = { configured: () => true }
const filled: ExecuteReply = { ok: true, status: "filled", orderId: 1, filledSize: "0.1", avgPrice: "100" }

describe("handleExecute", () => {
  it("passes the parsed JSON to the executor and returns its reply", async () => {
    const run = vi.fn(async () => filled)
    expect(await handleExecute(req(), run, on)).toEqual({ status: 200, json: filled })
    expect(run).toHaveBeenCalledWith({ a: 1 })
  })

  it.each([
    ["a cross-origin request", req({ headers: { ...ok, origin: "http://evil.example" } }), 403, "forbidden"],
    ["a missing origin", req({ headers: { host: ok.host, "content-type": ok["content-type"] } }), 403, "forbidden"],
    ["a non-JSON body type", req({ headers: { ...ok, "content-type": "text/plain" } }), 415, "unsupported_media_type"],
    ["a declared body over 4 KB", req({ headers: { ...ok, "content-length": "4097" } }), 413, "body_too_large"],
    ["an actual body over 4 KB", req({}, null), 413, "body_too_large"],
    ["bad JSON", req({}, "{"), 400, "invalid_request"],
    ["GET", req({ method: "GET" }), 405, "method_not_allowed"],
  ])("refuses %s without executing", async (_, r, status, error) => {
    const run = vi.fn(async () => filled)
    const reply = await handleExecute(r, run, on)
    expect(reply).toMatchObject({ status, json: { ok: false, error } })
    expect(run).not.toHaveBeenCalled()
  })

  it("never executes when offline (Playwright)", async () => {
    const run = vi.fn(async () => filled)
    expect(await handleExecute(req(), run, { ...on, offline: true })).toMatchObject({ status: 503, json: { error: "not_configured" } })
    expect(run).not.toHaveBeenCalled()
  })

  it("answers not_configured without a signer key, after the guards, without executing", async () => {
    const run = vi.fn(async () => filled)
    const off = { configured: () => false }
    expect(await handleExecute(req(), run, off)).toEqual({ status: 503, json: { ok: false, error: "not_configured" } })
    expect(await handleExecute(req({ headers: { ...ok, origin: "http://evil.example" } }), run, off)).toMatchObject({ status: 403 })
    expect(run).not.toHaveBeenCalled()
  })

  it("maps refusals to fixed statuses", async () => {
    const as = (error: string) => handleExecute(req(), async () => ({ ok: false, error }) as ExecuteReply, on)
    expect((await as("not_approved")).status).toBe(409)
    expect((await as("duplicate")).status).toBe(409)
    expect((await as("signer_unavailable")).status).toBe(503)
    expect((await as("frozen")).status).toBe(423)
    expect((await as("internal_error")).status).toBe(500)
  })
})

describe("handleExecutePreview", () => {
  beforeEach(resetExecuteGuardForTests)
  const hl = (mid: string) =>
    vi.fn(async (_url: unknown, init?: RequestInit) => {
      const type = JSON.parse(String(init?.body)).type
      return new Response(JSON.stringify(type === "meta" ? { universe: [{ name: "SOL", szDecimals: 2 }] } : { SOL: mid }))
    }) as unknown as typeof fetch
  const get = (url: string) => ({ method: "GET", url })

  it("sizes at the live testnet mid with the rule execution uses", async () => {
    const r = await handleExecutePreview(get("/?market=SOL&side=sell&notional=15"), { fetch: hl("64.928") })
    expect(r).toEqual({ status: 200, json: { ok: true, mid: 64.928, size: 0.23 } })
    expect(r.json).toMatchObject({ size: marketableOrder(64.928, false, 15, 2).size })
    const buy = await handleExecutePreview(get("/?market=SOL&side=buy&notional=15"), { fetch: hl("64.928") })
    expect(buy.json).toMatchObject({ size: marketableOrder(64.928, true, 15, 2).size })
  })

  it.each([
    ["a missing side", "/?market=SOL&notional=15"],
    ["a bad market", "/?market=SO%2FL&side=sell&notional=15"],
    ["a zero notional", "/?market=SOL&side=sell&notional=0"],
    ["a non-numeric notional", "/?market=SOL&side=sell&notional=abc"],
  ])("refuses %s without calling Hyperliquid", async (_, url) => {
    const f = hl("64.9")
    expect(await handleExecutePreview(get(url), { fetch: f })).toEqual({ status: 400, json: { ok: false, error: "invalid_request" } })
    expect(f).not.toHaveBeenCalled()
  })

  it("answers market_unavailable when the price cannot be read, without echoing the error", async () => {
    const f = vi.fn().mockRejectedValue(new Error("secret detail")) as unknown as typeof fetch
    const r = await handleExecutePreview(get("/?market=SOL&side=sell&notional=15"), { fetch: f })
    expect(r).toEqual({ status: 503, json: { ok: false, error: "market_unavailable" } })
  })

  it("is GET only and never calls Hyperliquid offline", async () => {
    const f = hl("64.9")
    expect(await handleExecutePreview({ method: "POST", url: "/" }, { fetch: f })).toMatchObject({ status: 405 })
    expect(await handleExecutePreview(get("/?market=SOL&side=sell&notional=15"), { fetch: f, offline: true })).toMatchObject({ status: 503 })
    expect(f).not.toHaveBeenCalled()
  })

  describe("market cache", () => {
    const url = get("/?market=SOL&side=sell&notional=15")
    const upstreamCalls = (f: typeof fetch) => vi.mocked(f).mock.calls.length

    it("reads Hyperliquid once per TTL, then again after it expires", async () => {
      const f = hl("64.928")
      let t = 0
      const opts = { fetch: f, now: () => t }
      await handleExecutePreview(url, opts)
      const calls = upstreamCalls(f)
      t = 4999
      expect(await handleExecutePreview(url, opts)).toMatchObject({ status: 200, json: { mid: 64.928 } })
      expect(upstreamCalls(f)).toBe(calls)
      t = 5000
      await handleExecutePreview(url, opts)
      expect(upstreamCalls(f)).toBe(2 * calls)
    })

    it("shares one upstream read between concurrent previews", async () => {
      const f = hl("64.928")
      const replies = await Promise.all([1, 2, 3].map(() => handleExecutePreview(url, { fetch: f })))
      expect(replies.map((r) => r.status)).toEqual([200, 200, 200])
      expect(upstreamCalls(f)).toBe(2) // one meta + one mids read, not three
    })

    it("serves unknown coins and case variants from the same read", async () => {
      const f = hl("64.928")
      const markets = ["NOPE", "NOPE", "sol", "Sol", "sOL", "SOL", "OTHER1"]
      const replies = []
      for (const m of markets) replies.push(await handleExecutePreview(get(`/?market=${m}&side=sell&notional=15`), { fetch: f }))
      expect(replies.map((r) => r.status)).toEqual([503, 503, 503, 503, 503, 200, 503])
      expect(upstreamCalls(f)).toBe(2) // one meta + one mids read for all seven
    })

    it("does not cache a failed read", async () => {
      const bad = vi.fn().mockRejectedValue(new Error("down")) as unknown as typeof fetch
      expect((await handleExecutePreview(url, { fetch: bad })).status).toBe(503)
      expect((await handleExecutePreview(url, { fetch: hl("64.928") })).status).toBe(200)
    })
  })
})

// The guard in front of the preview: same allowlist and a per-IP limit of its own, before any upstream call.
describe("handleExecutePreviewHttp guard", () => {
  beforeEach(resetExecuteGuardForTests)
  async function call(headers: Record<string, string>, env: Record<string, string> = {}, f: typeof fetch = vi.fn() as unknown as typeof fetch) {
    const req = Object.assign(Readable.from([]), { method: "GET", url: "/?market=SOL&side=sell&notional=15", headers, socket: { remoteAddress: "10.0.0.1" } }) as unknown as IncomingMessage
    const out = { status: 0, headers: {} as Record<string, string>, body: "" }
    const res = {
      setHeader: (k: string, v: string) => void (out.headers[k.toLowerCase()] = v),
      end: (b: string) => void (out.body = b),
      set statusCode(c: number) {
        out.status = c
      },
    } as unknown as ServerResponse
    await handleExecutePreviewHttp(req, res, { fetch: f, offline: true, env, now: () => 1000 })
    return out
  }
  const sameOrigin = { host: ok.host, "sec-fetch-site": "same-origin" }

  it("403s a foreign origin or no origin signal, without calling upstream", async () => {
    const f = vi.fn() as unknown as typeof fetch
    expect((await call({ host: ok.host, origin: "http://evil.example" }, {}, f)).status).toBe(403)
    expect((await call({ host: ok.host, "sec-fetch-site": "cross-site", origin: "http://evil.example" }, {}, f)).status).toBe(403)
    expect((await call({ host: ok.host }, {}, f)).status).toBe(403)
    expect(f).not.toHaveBeenCalled()
  })

  it("allows a same-origin browser GET (no Origin header) and an allowed Origin", async () => {
    // Past the guard, offline answers 503.
    expect((await call(sameOrigin)).status).toBe(503)
    expect((await call({ host: ok.host, origin: ok.origin })).status).toBe(503)
  })

  it("429s with Retry-After over 30 per window, MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT overrides, and /api/execute keeps its own counter", async () => {
    for (let i = 0; i < 30; i++) expect((await call(sameOrigin)).status).toBe(503)
    const r = await call(sameOrigin)
    expect(r.status).toBe(429)
    expect(r.headers["retry-after"]).toBe("60")
    resetExecuteGuardForTests()
    const env = { MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT: "1" }
    expect((await call(sameOrigin, env)).status).toBe(503)
    expect((await call(sameOrigin, env)).status).toBe(429)
  })
})

// The guard in front of handleExecute, as the dev plugin and the prod server both mount it.
describe("handleExecuteHttp guard", () => {
  beforeEach(resetExecuteGuardForTests)
  // Deps are empty: a refused request must never reach the signer, the ledger or Hyperliquid.
  const deps = {} as ExecuteDeps
  async function call(headers: Record<string, string>, env: Record<string, string> = {}, ip = "10.0.0.1") {
    const req = Object.assign(Readable.from(['{"a":1}']), { method: "POST", headers, socket: { remoteAddress: ip } }) as unknown as IncomingMessage
    const out = { status: 0, headers: {} as Record<string, string>, body: "" }
    const res = {
      setHeader: (k: string, v: string) => void (out.headers[k.toLowerCase()] = v),
      end: (b: string) => void (out.body = b),
      set statusCode(c: number) {
        out.status = c
      },
    } as unknown as ServerResponse
    await handleExecuteHttp(deps, req, res, { offline: true, env, configured: () => true, now: () => 1000 })
    return out
  }

  it("403s a disallowed origin", async () => {
    const r = await call({ ...ok, origin: "http://evil.example" })
    expect(r.status).toBe(403)
    expect(JSON.parse(r.body)).toEqual({ ok: false, error: "forbidden" })
    expect((await call({ host: ok.host, "content-type": ok["content-type"] })).status).toBe(403)
  })

  it("uses MIDBOOK_EXPLAIN_ALLOWED_ORIGINS", async () => {
    const env = { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://app.example" }
    expect((await call(ok, env)).status).toBe(403)
    // An allowed origin passes the guard; offline then answers 503.
    const r = await call({ host: "app.example", origin: "https://app.example", "content-type": "application/json" }, env)
    expect(r.status).toBe(503)
  })

  it("429s with Retry-After over 5 per window, and keys on the socket address unless trust-proxy", async () => {
    for (let i = 0; i < 5; i++) expect((await call({ ...ok, "x-forwarded-for": `1.1.1.${i}` })).status).toBe(503)
    const r = await call({ ...ok, "x-forwarded-for": "1.1.1.99" })
    expect(r.status).toBe(429)
    expect(r.headers["retry-after"]).toBe("60")
    expect(JSON.parse(r.body)).toEqual({ ok: false, error: "rate_limited" })
    // Another socket address has its own budget.
    expect((await call(ok, {}, "10.0.0.2")).status).toBe(503)
  })

  it("keys on the rightmost X-Forwarded-For hop with MIDBOOK_TRUST_PROXY=1 and honours MIDBOOK_EXECUTE_RATE_LIMIT", async () => {
    const env = { MIDBOOK_TRUST_PROXY: "1", MIDBOOK_EXECUTE_RATE_LIMIT: "1" }
    expect((await call({ ...ok, "x-forwarded-for": "1.1.1.1, 5.5.5.5" }, env)).status).toBe(503)
    expect((await call({ ...ok, "x-forwarded-for": "2.2.2.2, 5.5.5.5" }, env)).status).toBe(429)
    expect((await call({ ...ok, "x-forwarded-for": "2.2.2.2, 6.6.6.6" }, env)).status).toBe(503)
  })
})
