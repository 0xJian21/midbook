import { describe, expect, it } from "vitest"
import { routeMessage } from "../chatRoute"
import { marketPrompt, parseSignal } from "./drop"

const news = { title: "Bitcoin slides", url: "https://www.coindesk.com/markets/2026/12/05/x", sourceName: "CoinDesk" }
const market = { question: "Will BTC hit $120k in December?", outcome: "Yes", price: 0.34 }

describe("parseSignal", () => {
  it("accepts an allowlisted news story and a well-formed market", () => {
    expect(parseSignal(JSON.stringify({ kind: "news", source: news }))).toEqual({ kind: "news", source: news })
    expect(parseSignal(JSON.stringify({ kind: "market", market }))).toEqual({ kind: "market", market })
  })

  it("drops anything else: other outlets, bad odds, junk", () => {
    expect(parseSignal(JSON.stringify({ kind: "news", source: { ...news, url: "https://evil.example/x" } }))).toBeNull()
    expect(parseSignal(JSON.stringify({ kind: "market", market: { ...market, price: 2 } }))).toBeNull()
    expect(parseSignal(JSON.stringify({ kind: "market", market: { ...market, question: "x".repeat(201) } }))).toBeNull()
    expect(parseSignal("{nope")).toBeNull()
    expect(parseSignal("null")).toBeNull()
  })

  it("a dropped market asks the chat for the prediction-market hedge", () => {
    const text = marketPrompt(market)
    expect(text).toBe('Hedge with a prediction market: "Will BTC hit $120k in December?" (Yes 34%)')
    expect(routeMessage(text, false).kind).toBe("prediction")
  })
})
