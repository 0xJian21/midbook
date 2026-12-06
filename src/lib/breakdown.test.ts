import { describe, expect, it } from "vitest"
import { byCategory, byPlatformName, movers } from "@/lib/breakdown"
import { autoPairs, type Item } from "@/lib/portfolioModel"
import { parsePredictionPositions } from "@/lib/predictions"

const item = (x: Partial<Item>): Item => ({ id: "a", address: "0xa", platform: "spot", venue: "Hyperliquid", coin: "ETH", side: "long", valueUsd: 100, size: 1, fundingAnnualPct: null, ...x }) as Item
const pos = parsePredictionPositions("0xa", {
  data: [
    { title: "BTC above 100k?", outcome: "Yes", current_size: 50, current_value: 25, current_price: 0.5, avg_price: 0.4, unrealized_pnl: 5, event_slug: "btc-100k", icon: "https://x/i.png", token_id: "1" },
    { title: "Closed", outcome: "No", current_size: 5, current_value: 1, status: "CLOSED" },
    { title: "Bad slug", outcome: "No", current_size: 5, current_value: 2, event_slug: "../x", icon: "http://x" },
  ],
})

describe("prediction positions", () => {
  it("keeps open positions, links only clean slugs and https icons", () => {
    expect(pos.map((p) => p.title)).toEqual(["BTC above 100k?", "Bad slug"])
    expect(pos[0]).toMatchObject({ valueUsd: 25, pnlUsd: 5, url: "https://polymarket.com/event/btc-100k", icon: "https://x/i.png" })
    expect(pos[1]).toMatchObject({ url: null, icon: null })
  })
  it("refuses a body without a list", () => {
    expect(() => parsePredictionPositions("0xa", { error: "x" })).toThrow()
  })
})

describe("breakdown", () => {
  const items = [item({ coin: "ETH", valueUsd: 300 }), item({ id: "b", platform: "perps", side: "short", coin: "ETH", valueUsd: 200 })]
  it("splits by category with shares of the gross total, largest first", () => {
    expect(byCategory(items, pos).map((s) => [s.key, s.usd, Math.round(s.pct)])).toEqual([
      ["holdings", 300, 57],
      ["perps", 200, 38],
      ["predictions", 27, 5],
    ])
  })
  it("splits by platform", () => {
    expect(byPlatformName(items, []).map((s) => [s.key, s.usd])).toEqual([["Hyperliquid", 500]])
  })
  it("movers: a 10% rise gains on the long and loses on the short", () => {
    const m = movers(items, { ETH: { markPx: 110, prevDayPx: 100, funding: 0 } })
    expect(m).toHaveLength(1)
    expect(m[0].changePct).toBeCloseTo(10)
    expect(m[0].pnlUsd).toBeCloseTo(300 - 300 / 1.1 - (200 - 200 / 1.1))
  })
  it("skips coins without a previous price", () => {
    expect(movers(items, { ETH: { markPx: 110, funding: 0 } })).toEqual([])
  })
})

describe("autoPairs", () => {
  it("pairs spot with a short perp on the same coin and wallet; the rest is unhedged", () => {
    const xs = [
      item({ id: "s-eth", coin: "ETH" }),
      item({ id: "p-eth", coin: "ETH", platform: "perps", side: "short" }),
      item({ id: "s-sol", coin: "SOL" }),
      item({ id: "p-btc", coin: "BTC", platform: "perps", side: "long" }),
      item({ id: "p-eth-other", coin: "ETH", platform: "perps", side: "short", address: "0xb" }),
      item({ id: "s-hype", coin: "HYPE", valueUsd: 2 }),
      item({ id: "p-hype", coin: "HYPE", platform: "perps", side: "short", valueUsd: 60000 }),
      item({ id: "s-usdc", coin: "USDC", valueUsd: 5000 }),
    ]
    const r = autoPairs(xs)
    expect(r.pairs).toEqual([{ spotId: "s-eth", perpId: "p-eth" }])
    // Dust HYPE spot is no hedge for the short; USDC is never "unhedged".
    expect(r.unpaired.map((i) => i.id)).toEqual(["s-sol", "p-btc", "p-eth-other", "s-hype", "p-hype"])
  })
})
