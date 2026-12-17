import { describe, expect, it, vi } from "vitest"
import { fetchReference, parseCoins } from "./reference.ts"

const good = {
  bitcoin: { usd: 45799, last_updated_at: 1797511065 },
  ethereum: { usd: "x", last_updated_at: 1 },
  solana: { usd: Infinity },
  hyperliquid: { usd: -1 },
  "pump-fun": { usd: 0.0025, last_updated_at: "soon" },
}
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>

describe("parseCoins", () => {
  it("maps wrapped spot coins to their underlying and dedupes", () => {
    expect(parseCoins("UBTC,btc,USOL,UETH,UPUMP")).toEqual(["BTC", "ETH", "PUMP", "SOL"])
  })
  it.each([null, "", "DOGE", "BTC,DOGE", "__proto__", "constructor", "BTC,,ETH"])("rejects %s", (c) => {
    expect(parseCoins(c)).toBeNull()
  })
})

describe("fetchReference", () => {
  it("asks for the CoinGecko ids and rebuilds the prices", async () => {
    const f = reply({ bitcoin: { usd: 45799, last_updated_at: 1797511065, extra: "x" }, solana: { usd: 57 } })
    const r = await fetchReference(["BTC", "SOL"], f)
    expect(String(f.mock.calls[0][0])).toBe("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,solana&vs_currencies=usd&include_last_updated_at=true")
    expect(r).toEqual({ ok: true, prices: [{ coin: "BTC", cgPriceUsd: 45799, lastUpdatedAt: 1797511065 }, { coin: "SOL", cgPriceUsd: 57, lastUpdatedAt: null }] })
  })

  it("drops non-finite, non-positive and non-number prices", async () => {
    const r = await fetchReference(["BTC", "ETH", "SOL", "HYPE", "PUMP"], reply(good))
    expect(r).toEqual({ ok: true, prices: [{ coin: "BTC", cgPriceUsd: 45799, lastUpdatedAt: 1797511065 }, { coin: "PUMP", cgPriceUsd: 0.0025, lastUpdatedAt: null }] })
  })

  it("fails when no price survives, and flags a 429", async () => {
    expect(await fetchReference(["ETH"], reply(good))).toEqual({ ok: false, rateLimited: false })
    expect(await fetchReference(["ETH"], reply({}, 429))).toEqual({ ok: false, rateLimited: true })
    expect(await fetchReference(["ETH"], reply({}, 503))).toEqual({ ok: false, rateLimited: false })
    expect(await fetchReference(["ETH"], vi.fn().mockRejectedValue(new Error("timeout")))).toEqual({ ok: false, rateLimited: false })
  })

  it("sends the Demo key header only when a key is given", async () => {
    const keyless = reply(good)
    await fetchReference(["BTC"], keyless)
    expect((keyless.mock.calls[0][1] as RequestInit).headers).not.toHaveProperty("x-cg-demo-api-key")
    const keyed = reply(good)
    await fetchReference(["BTC"], keyed, "demo-key")
    expect((keyed.mock.calls[0][1] as RequestInit).headers).toHaveProperty("x-cg-demo-api-key", "demo-key")
  })
})
