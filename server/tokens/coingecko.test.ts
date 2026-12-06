import { describe, expect, it } from "vitest"
import { fetchTrendingTokens } from "./coingecko.ts"

const trending = { coins: [{ item: { id: "bitcoin" } }, { item: { id: "Bad Id" } }, { item: { id: "hyperliquid" } }] }
const markets = [
  { id: "bitcoin", symbol: "btc", name: "Bitcoin", image: "https://img.test/btc.png", current_price: 44145, price_change_percentage_24h: -12.3, sparkline_in_7d: { price: Array.from({ length: 168 }, (_, i) => 50000 - i) } },
  { id: "hyperliquid", symbol: "hype", name: "Hyperliquid", image: "javascript:alert(1)", current_price: "x", price_change_percentage_24h: null },
]

const fake = (a: unknown, b: unknown) => {
  const urls: string[] = []
  const f = (async (u: string | URL) => {
    urls.push(String(u))
    return new Response(JSON.stringify(urls.length === 1 ? a : b))
  }) as typeof fetch
  return { f, urls }
}

describe("fetchTrendingTokens", () => {
  it("rebuilds tokens from the trending list and one markets call", async () => {
    const { f, urls } = fake(trending, markets)
    const r = await fetchTrendingTokens(f)
    expect(urls[1]).toContain("ids=bitcoin,hyperliquid&sparkline=true")
    if (!r.ok) throw new Error(r.error)
    expect(r.tokens[0]).toMatchObject({ symbol: "BTC", priceUsd: 44145, change24h: -12.3, image: "https://img.test/btc.png" })
    expect(r.tokens[0].sparkline.length).toBeLessThanOrEqual(42)
    expect(r.tokens[1]).toMatchObject({ symbol: "HYPE", image: null, priceUsd: null, sparkline: [] })
  })

  it("fails plainly on a bad reply", async () => {
    expect(await fetchTrendingTokens(fake({ nope: 1 }, []).f)).toEqual({ ok: false, error: "bad_response" })
  })
})
