import { describe, expect, it, vi } from "vitest"
import { fetchQuote, quoteUrl } from "./quote"

const reply = (json: unknown) => vi.fn(async () => ({ json: async () => json }) as Response) as unknown as typeof fetch
const quote = { underlying: "ETH", amountIn: "3", amountOutUsdc: "4676.17", usdcPerUnit: 1558.7, source: "Uniswap v3 QuoterV2", chain: "Ethereum", pool: "WETH/USDC 0.05%", quotedAt: "2026-12-04T00:00:00.000Z" }

describe("fetchQuote", () => {
  it("builds the url", () => expect(quoteUrl("ETH", 3.5)).toBe("/api/quote?underlying=ETH&amount=3.5"))
  it("returns a well-formed quote", async () => {
    expect(await fetchQuote("ETH", 3, reply({ ok: true, quote }))).toEqual({ status: "ok", quote })
  })
  it("maps no_pool", async () => {
    expect(await fetchQuote("SOL", 3, reply({ ok: false, error: "no_pool" }))).toEqual({ status: "no_pool" })
  })
  it("maps errors, junk and network failure to failed", async () => {
    expect(await fetchQuote("ETH", 3, reply({ ok: false, error: "rpc_failed" }))).toEqual({ status: "failed" })
    expect(await fetchQuote("ETH", 3, reply({ ok: true, quote: { ...quote, quotedAt: "" } }))).toEqual({ status: "failed" })
    expect(await fetchQuote("ETH", 3, vi.fn().mockRejectedValue(new Error("x")) as unknown as typeof fetch)).toEqual({ status: "failed" })
  })
})
