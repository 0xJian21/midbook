import { describe, expect, it, vi } from "vitest"
import { demoPreview, fetchExecutionPreview } from "./executionPreview"

const d = { market: "SOL", side: "sell" as const, size: 0.15, notionalUsd: 15 }
const json = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

describe("fetchExecutionPreview", () => {
  it("uses the size and mid the server computed from the live testnet price", async () => {
    const f = json(200, { ok: true, mid: 64.93, size: 0.23 })
    expect(await fetchExecutionPreview(d, undefined, f)).toEqual({ source: "testnet", size: 0.23, mid: 64.93 })
    expect(f).toHaveBeenCalledWith("/api/execute-preview?market=SOL&side=sell&notional=15", expect.anything())
  })

  it("falls back to the demo price on a refusal, a malformed reply or a network error", async () => {
    const demo = { source: "demo", size: 0.15, mark: 100 }
    expect(await fetchExecutionPreview(d, undefined, json(503, { ok: false, error: "market_unavailable" }))).toEqual(demo)
    expect(await fetchExecutionPreview(d, undefined, json(200, { ok: true, mid: 0, size: 0.23 }))).toEqual(demo)
    expect(await fetchExecutionPreview(d, undefined, json(200, { ok: true, mid: "64.9", size: 0.23 }))).toEqual(demo)
    expect(await fetchExecutionPreview(d, undefined, vi.fn().mockRejectedValue(new Error("x")) as unknown as typeof fetch)).toEqual(demo)
  })

  it("demoPreview derives the mark from the draft", () => {
    expect(demoPreview(d)).toEqual({ source: "demo", size: 0.15, mark: 100 })
  })
})
