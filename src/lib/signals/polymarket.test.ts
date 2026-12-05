import { describe, expect, it, vi } from "vitest"
import { fetchTrending, headlineOdds, parseMarket, parseTrendingReply, TrendingError } from "./polymarket"
import type { TrendingMarket } from "./types"

// Every call is a fake fetch: nothing here reaches the network.
const MARKET: TrendingMarket = {
  id: "7425125",
  question: "Will the price of Ethereum be above $4,000 on December 31?",
  slug: "eth-above-4000-dec-31",
  url: "https://polymarket.com/event/ethereum-above-on-december-31-2026",
  outcomes: [
    { name: "Yes", price: 0.22 },
    { name: "No", price: 0.78 },
  ],
  volume24h: 125000,
  endDate: "2026-12-31T17:00:00.000Z",
  underlying: "ETH",
}
const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>
const signal = () => new AbortController().signal

describe("parseMarket", () => {
  it("keeps a well-formed market as is", () => {
    expect(parseMarket(MARKET)).toEqual(MARKET)
    expect(parseMarket({ ...MARKET, endDate: null })).toEqual({ ...MARKET, endDate: null })
  })

  it("drops unknown fields", () => {
    expect(parseMarket({ ...MARKET, extra: "<script>" })).toEqual(MARKET)
  })

  it.each([
    ["a link off polymarket.com", { url: "https://evil.example/event/x" }],
    ["a javascript link", { url: "javascript:alert(1)" }],
    ["a link with a path trick", { url: "https://polymarket.com/event/../../x" }],
    ["an unknown underlying", { underlying: "DOGE" }],
    ["a price above 1", { outcomes: [{ name: "Yes", price: 1.2 }, { name: "No", price: 0 }] }],
    ["a single outcome", { outcomes: [{ name: "Yes", price: 0.5 }] }],
    ["a string price", { outcomes: [{ name: "Yes", price: "0.2" }, { name: "No", price: 0.8 }] }],
    ["a negative volume", { volume24h: -1 }],
    ["a bad end date", { endDate: "soon" }],
    ["an empty question", { question: "" }],
    ["an overlong question", { question: "x".repeat(301) }],
  ])("drops %s", (_, patch) => {
    expect(parseMarket({ ...MARKET, ...patch })).toBeNull()
  })
})

describe("parseTrendingReply", () => {
  it("returns the markets and fetch time", () => {
    expect(parseTrendingReply({ ok: true, markets: [MARKET], fetchedAt: 5 }, 200)).toEqual({ markets: [MARKET], fetchedAt: 5 })
  })

  it("refuses the whole reply when one market is malformed, rather than guessing", () => {
    expect(() => parseTrendingReply({ ok: true, markets: [MARKET, { ...MARKET, url: "https://x.y" }], fetchedAt: 5 }, 200)).toThrow(
      "unreadable market",
    )
  })

  it("turns each server error code into plain words", () => {
    expect(() => parseTrendingReply({ ok: false, error: "upstream_failed" }, 502)).toThrow("Polymarket's public API did not answer")
    expect(() => parseTrendingReply({ ok: false, error: "rate_limited" }, 429)).toThrow("too many requests")
    expect(() => parseTrendingReply({ ok: false, error: "something_new" }, 500)).toThrow("HTTP 500")
    expect(() => parseTrendingReply({ markets: [] }, 200)).toThrow("unreadable reply")
    expect(() => parseTrendingReply("x", 404)).toThrow(TrendingError)
  })
})

describe("fetchTrending", () => {
  it("asks the server for the given underlyings with the caller's signal", async () => {
    const f = reply(200, { ok: true, markets: [MARKET], fetchedAt: 1 })
    const s = signal()
    expect((await fetchTrending(["ETH", "BTC"], s, f)).markets).toEqual([MARKET])
    expect(f.mock.calls[0][0]).toBe("/api/polymarket/trending?underlyings=ETH,BTC")
    expect(f.mock.calls[0][1]).toEqual({ signal: s })
  })

  it("says honestly when the server cannot be reached or sends no JSON", async () => {
    const down = vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) as unknown as typeof fetch
    await expect(fetchTrending(["ETH"], signal(), down)).rejects.toThrow("could not be reached")
    await expect(fetchTrending(["ETH"], signal(), reply(504, "<html>gateway</html>"))).rejects.toThrow("HTTP 504 without a readable body")
  })

  it("rethrows an abort as is", async () => {
    const ctl = new AbortController()
    ctl.abort()
    const f = vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError")) as unknown as typeof fetch
    await expect(fetchTrending(["ETH"], ctl.signal, f)).rejects.toMatchObject({ name: "AbortError" })
  })
})

describe("headlineOdds", () => {
  it("is the Yes price for a binary market, else the leading outcome", () => {
    expect(headlineOdds(MARKET)).toEqual({ outcome: "Yes", price: 0.22 })
    const multi = { ...MARKET, outcomes: [{ name: "Up", price: 0.3 }, { name: "Down", price: 0.7 }] }
    expect(headlineOdds(multi)).toEqual({ outcome: "Down", price: 0.7 })
  })
})
