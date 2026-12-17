import { beforeEach, describe, expect, it, vi } from "vitest"
import { handleReference, handleReferenceHttp, resetMarketForTests } from "./market-route.ts"

const body = { bitcoin: { usd: 45799, last_updated_at: 100 } }
const cg = (status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>
const get = (url = "/api/market/reference?coins=UBTC") => ({ method: "GET", url })

beforeEach(resetMarketForTests)

describe("handleReference", () => {
  it("returns per-coin prices and serves a cache hit within 60 s", async () => {
    const f = cg()
    let t = 1000
    const opts = { env: {}, fetch: f, now: () => t }
    const r = await handleReference(get(), opts)
    expect(r).toEqual({ status: 200, json: { ok: true, prices: [{ coin: "BTC", cgPriceUsd: 45799, lastUpdatedAt: 100, fetchedAt: 1000, stale: false }] } })
    t = 60_999
    expect(await handleReference(get("/?coins=BTC"), opts)).toMatchObject({ status: 200 })
    expect(f).toHaveBeenCalledTimes(1)
    t = 61_000
    await handleReference(get(), opts)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("refuses unknown coins without a fetch", async () => {
    const f = cg()
    expect(await handleReference(get("/?coins=DOGE"), { env: {}, fetch: f })).toEqual({ status: 400, json: { ok: false, error: "invalid_coins" } })
    expect(f).not.toHaveBeenCalled()
  })

  it("serves the last good reply as stale on a 429 and does not call again for 60 s", async () => {
    let t = 1000
    const ok = cg()
    await handleReference(get(), { env: {}, fetch: ok, now: () => t })
    t = 70_000
    const limited = cg(429)
    const r = await handleReference(get(), { env: {}, fetch: limited, now: () => t })
    expect(r).toMatchObject({ status: 200, json: { prices: [{ coin: "BTC", cgPriceUsd: 45799, fetchedAt: 1000, stale: true }] } })
    t = 129_999
    await handleReference(get(), { env: {}, fetch: limited, now: () => t })
    expect(limited).toHaveBeenCalledTimes(1)
    t = 130_000
    await handleReference(get(), { env: {}, fetch: limited, now: () => t })
    expect(limited).toHaveBeenCalledTimes(2)
  })

  it("answers 502 upstream_failed on a 429 with no cache", async () => {
    expect(await handleReference(get(), { env: {}, fetch: cg(429) })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
  })

  it("passes the Demo key upstream when set and never returns it", async () => {
    const f = cg()
    const r = await handleReference(get(), { env: { COINGECKO_DEMO_API_KEY: "secret-demo-key" }, fetch: f })
    expect((f.mock.calls[0][1] as RequestInit).headers).toHaveProperty("x-cg-demo-api-key", "secret-demo-key")
    expect(JSON.stringify(r)).not.toContain("secret-demo-key")
  })

  it("is GET only and never fetches offline", async () => {
    const f = cg()
    expect(await handleReference({ method: "POST", url: "/" }, { env: {}, fetch: f })).toMatchObject({ status: 405 })
    expect(await handleReference(get(), { env: {}, fetch: f, offline: true })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
    expect(f).not.toHaveBeenCalled()
  })
})

describe("handleReferenceHttp guard", () => {
  it("refuses a cross-origin request before any fetch", async () => {
    const f = cg()
    const req = { method: "GET", url: "/api/market/reference?coins=BTC", headers: { origin: "https://evil.example" }, socket: { remoteAddress: "1.2.3.4" } }
    const res = { statusCode: 0, setHeader: vi.fn(), writeHead: vi.fn(), end: vi.fn() }
    await handleReferenceHttp(req as never, res as never, { env: {}, fetch: f })
    expect(f).not.toHaveBeenCalled()
    expect(JSON.stringify([res.writeHead.mock.calls, res.end.mock.calls, res.statusCode])).toMatch(/403|forbidden/)
  })
})
