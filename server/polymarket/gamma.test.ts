import { readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import { fetchTrending, GAMMA_MARKETS_URL, normalizeMarket, normalizeMarkets } from "./gamma.ts"

// A trimmed capture of the real Gamma /markets reply (crypto tag, Dec 5 2026). Nothing here reaches the network.
const FIXTURE = readFileSync(new URL("./fixtures/gamma-markets.json", import.meta.url), "utf8")
const raw = () => JSON.parse(FIXTURE) as Record<string, unknown>[]
const ok = (body: string) => vi.fn(async () => new Response(body, { status: 200 })) as unknown as typeof fetch & ReturnType<typeof vi.fn>

describe("normalizeMarket", () => {
  it("rebuilds a real market with parsed outcomes, the event URL and the matched underlying", () => {
    const eth = raw().find((m) => m.id === "7425125")
    expect(normalizeMarket(eth)).toEqual({
      image: null,
      id: "7425125",
      question: "Will the price of Ethereum be above $1,400 on December 5?",
      slug: expect.any(String),
      url: "https://polymarket.com/event/ethereum-above-on-december-5-2026",
      outcomes: [
        { name: "Yes", price: 0.624 },
        { name: "No", price: 0.376 },
      ],
      volume24h: expect.any(Number),
      endDate: expect.stringMatching(/^2026-12-05T/),
      underlying: "ETH",
    })
  })

  it("keeps the crypto markets and drops the non-crypto one", () => {
    const markets = normalizeMarkets(raw())!
    expect(markets.length).toBe(raw().length - 1)
    expect(markets.some((m) => m.question.includes("Fed"))).toBe(false)
    expect(new Set(markets.map((m) => m.underlying))).toEqual(new Set(["BTC", "ETH", "SOL"]))
  })

  const base = { id: "1", question: "Will Bitcoin reach $100,000?", slug: "btc-100k", outcomes: '["Yes","No"]', outcomePrices: '["0.2","0.8"]', volume24hr: 10 }
  it.each([
    ["outcomes that are not a JSON string", { outcomes: ["Yes", "No"] }],
    ["broken JSON", { outcomePrices: '["0.2",' }],
    ["mismatched lengths", { outcomePrices: '["0.2"]' }],
    ["a price above 1", { outcomePrices: '["1.2","0.8"]' }],
    ["a non-numeric price", { outcomePrices: '["x","0.8"]' }],
    ["a bad slug", { slug: "../../evil" }],
    ["a non-numeric id", { id: "abc" }],
    ["a closed market", { closed: true }],
    ["a missing question", { question: undefined }],
    ["an overlong question", { question: "Bitcoin " + "x".repeat(400) }],
  ])("drops %s", (_, patch) => {
    expect(normalizeMarket({ ...base, ...patch })).toBeNull()
  })

  it("falls back to the market slug, zero volume and a null end date", () => {
    expect(normalizeMarket({ ...base, volume24hr: "nope", endDate: "soon" })).toMatchObject({
      url: "https://polymarket.com/event/btc-100k",
      volume24h: 0,
      endDate: null,
    })
  })

  it("refuses a body that is not an array", () => {
    expect(normalizeMarkets({ markets: [] })).toBeNull()
  })
})

describe("fetchTrending", () => {
  it("GETs the crypto markets URL without following redirects", async () => {
    const f = ok(FIXTURE)
    const r = await fetchTrending(f)
    expect(r.ok).toBe(true)
    expect(f.mock.calls[0][0]).toBe(GAMMA_MARKETS_URL)
    expect(f.mock.calls[0][1]).toMatchObject({ redirect: "error" })
  })

  it("maps a network error or non-2xx to upstream_failed and bad JSON to bad_response", async () => {
    expect(await fetchTrending(vi.fn().mockRejectedValue(new Error("secret")))).toEqual({ ok: false, error: "upstream_failed" })
    expect(await fetchTrending(vi.fn(async () => new Response("down", { status: 503 })))).toEqual({ ok: false, error: "upstream_failed" })
    expect(await fetchTrending(ok("<html>"))).toEqual({ ok: false, error: "bad_response" })
    expect(await fetchTrending(ok('{"a":1}'))).toEqual({ ok: false, error: "bad_response" })
  })
})
