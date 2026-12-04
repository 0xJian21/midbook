import { describe, expect, it, vi } from "vitest"
import type { ExecuteReply } from "../../src/lib/execute.ts"
import type { AuditRequest } from "./audit-route.ts"
import { marketableOrder } from "../hl/exchange.ts"
import { handleExecute, handleExecutePreview } from "./execute-route.ts"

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
    expect((await as("internal_error")).status).toBe(500)
  })
})

describe("handleExecutePreview", () => {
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
})
