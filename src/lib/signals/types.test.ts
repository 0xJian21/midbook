import { describe, expect, it } from "vitest"
import { matchUnderlying, mentions } from "./types"

describe("matchUnderlying", () => {
  it.each([
    ["Will the price of Ethereum be above $1,400 on December 5?", "ETH"],
    ["Will ETH reach $3,000?", "ETH"],
    ["Ether ETF flows", "ETH"],
    ["Will Bitcoin dip to $40,000?", "BTC"],
    ["BTC sinks to $48,000", "BTC"],
    ["Will Solana dip to $50?", "SOL"],
    ["HYPE unlock next week", "HYPE"],
    ["Hyperliquid volume record", "HYPE"],
    ["Will ETH flip BTC by 2027?", "ETH"],
    ["Bitcoin outpaces ETH", "BTC"],
  ])("%s -> %s", (text, u) => {
    expect(matchUnderlying(text)).toBe(u)
  })

  it.each(["Fed decision in December?", "Is the hype real?", "sol y sombra", "Tether mints", "Ethernet cables"])("matches nothing in %s", (text) => {
    expect(matchUnderlying(text)).toBeNull()
  })

  it("only considers the given underlyings", () => {
    expect(matchUnderlying("Will ETH flip BTC?", ["BTC"])).toBe("BTC")
  })
})

describe("mentions", () => {
  it("is false for an unknown or prototype underlying", () => {
    expect(mentions("Dogecoin rallies", "DOGE")).toBe(false)
    expect(mentions("toString", "toString")).toBe(false)
    expect(mentions("Solana outage", "SOL")).toBe(true)
  })
})
