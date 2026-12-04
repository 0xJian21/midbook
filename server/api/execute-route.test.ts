import { describe, expect, it, vi } from "vitest"
import type { ExecuteReply } from "../../src/lib/execute.ts"
import type { AuditRequest } from "./audit-route.ts"
import { handleExecute } from "./execute-route.ts"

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
