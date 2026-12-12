import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { lastFeed } from "./feed"

const news = { title: "ETH ETF flows", url: "https://www.coindesk.com/markets/eth", publishedAt: null, source: "coindesk", sourceName: "CoinDesk", summary: "", image: null }
const market = { id: "1", question: "ETH above $4,000?", slug: "eth-4000", url: "https://polymarket.com/event/eth-4000", outcomes: [{ name: "Yes", price: 0.2 }, { name: "No", price: 0.8 }], volume24h: 1, endDate: null, underlying: "ETH" }
const token = { id: "eth", symbol: "ETH", name: "Ethereum", image: null, priceUsd: 3000, change24h: 1, sparkline: [] }

describe("lastFeed", () => {
  const store = new Map<string, string>()
  beforeEach(() => vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }))
  afterEach(() => {
    vi.unstubAllGlobals()
    store.clear()
  })
  const save = (f: unknown, at = Date.now()) => store.set("midbook.feed.v1", JSON.stringify({ at, f }))

  it("returns a recent feed that passes the reply checks", () => {
    save({ news: [news], markets: [market], tokens: [token], failed: ["tokens"] })
    expect(lastFeed()).toEqual({ news: [news], markets: [market], tokens: [token], failed: ["tokens"] })
  })

  it("drops stored links and images that a fresh reply would refuse", () => {
    save({
      news: [news, { ...news, url: "javascript:alert(1)" }, { ...news, url: "https://evil.example/x" }],
      markets: [{ ...market, url: "javascript:alert(1)" }],
      tokens: [{ ...token, image: "javascript:alert(1)" }],
      failed: [],
    })
    expect(lastFeed()).toEqual({ news: [news], markets: [], tokens: [{ ...token, image: null }], failed: [] })
  })

  it("ignores a stale, malformed or missing entry", () => {
    save({ news: [news], markets: [], tokens: [], failed: [] }, Date.now() - 600_001)
    expect(lastFeed()).toBeNull()
    store.set("midbook.feed.v1", "{")
    expect(lastFeed()).toBeNull()
    store.set("midbook.feed.v1", JSON.stringify({ at: Date.now(), f: null }))
    expect(lastFeed()).toBeNull()
  })
})
