import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { handleTrending, MAX_PER_UNDERLYING, pickTrending, resetPolymarketForTests } from "./polymarket-route.ts"
import type { TrendingMarket } from "../../src/lib/signals/types.ts"

const FIXTURE = readFileSync(new URL("../polymarket/fixtures/gamma-markets.json", import.meta.url), "utf8")
const gamma = () => vi.fn(async () => new Response(FIXTURE)) as unknown as typeof fetch & ReturnType<typeof vi.fn>
const get = (url: string) => ({ method: "GET", url })

beforeEach(resetPolymarketForTests)

describe("handleTrending", () => {
  it("makes one Gamma request for concurrent cache misses", async () => {
    const f = gamma()
    const opts = { env: {}, fetch: f, now: () => 1000 }
    const replies = await Promise.all([1, 2, 3].map(() => handleTrending(get("/"), opts)))
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200])
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("returns markets for the asked underlyings and caches the upstream list for 60 s", async () => {
    const f = gamma()
    let t = 1000
    const opts = { env: {}, fetch: f, now: () => t }
    const r = await handleTrending(get("/api/polymarket/trending?underlyings=ETH,SOL"), opts)
    expect(r.status).toBe(200)
    const json = r.json as { ok: true; markets: TrendingMarket[]; fetchedAt: number }
    expect(json.ok).toBe(true)
    expect(json.fetchedAt).toBe(1000)
    expect(new Set(json.markets.map((m) => m.underlying))).toEqual(new Set(["ETH", "SOL"]))
    t = 60_999
    const btc = (await handleTrending(get("/?underlyings=btc"), opts)).json as { markets: TrendingMarket[] }
    expect(btc.markets.every((m) => m.underlying === "BTC")).toBe(true)
    expect(f).toHaveBeenCalledTimes(1)
    t = 61_000
    await handleTrending(get("/"), opts)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it.each(["DOGE", "ETH,DOGE", "__proto__", "ETH,BTC,SOL,HYPE,ETH"])("refuses underlyings=%s without a fetch", async (u) => {
    const f = gamma()
    expect(await handleTrending(get(`/?underlyings=${u}`), { env: {}, fetch: f })).toEqual({ status: 400, json: { ok: false, error: "invalid_underlyings" } })
    expect(f).not.toHaveBeenCalled()
  })

  it("answers upstream_failed without echoing the error, and does not cache it", async () => {
    const down = vi.fn().mockRejectedValue(new Error("secret detail"))
    expect(await handleTrending(get("/"), { env: {}, fetch: down })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
    expect((await handleTrending(get("/"), { env: {}, fetch: gamma() })).status).toBe(200)
  })

  it("is GET only and never fetches offline", async () => {
    const f = gamma()
    expect(await handleTrending({ method: "POST", url: "/" }, { env: {}, fetch: f })).toMatchObject({ status: 405 })
    expect(await handleTrending(get("/"), { env: {}, fetch: f, offline: true })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
    expect(f).not.toHaveBeenCalled()
  })
})

describe("pickTrending", () => {
  const m = (id: number, underlying: TrendingMarket["underlying"], volume24h: number): TrendingMarket => ({
    id: String(id), question: "q", slug: "s", url: "u", outcomes: [], volume24h, endDate: null, underlying,
  })
  it("sorts by 24h volume and keeps at most a few per underlying", () => {
    const list = [...Array.from({ length: 8 }, (_, i) => m(i, "BTC", 100 + i)), m(99, "ETH", 1)]
    const picked = pickTrending(list, ["BTC", "ETH"])
    expect(picked.filter((x) => x.underlying === "BTC")).toHaveLength(MAX_PER_UNDERLYING)
    expect(picked[0].volume24h).toBe(107)
    expect(picked.at(-1)!.underlying).toBe("ETH")
  })
})
