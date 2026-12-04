import { describe, expect, it, vi } from "vitest"
import { POOLS, decodeAmountOut, encodeQuoteCall, fromUnits, getQuote, toUnits } from "./quote.ts"

const word = (n: bigint) => "0x" + n.toString(16).padStart(64, "0")
const rpc = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response)
const now = () => new Date("2026-12-04T00:00:00.000Z")

describe("units", () => {
  it("converts decimals exactly", () => {
    expect(toUnits("1.5", 18)).toBe(1_500_000_000_000_000_000n)
    expect(fromUnits(1_558_724_567n, 6)).toBe("1558.724567")
    expect(fromUnits(2_000_000n, 6)).toBe("2")
  })
  it("rejects malformed, zero and over-precise amounts", () => {
    for (const a of ["", "0", "-1", "1e3", "abc", "1.0000000000000000001"]) expect(toUnits(a, 18)).toBeNull()
  })
})

describe("encoding", () => {
  it("encodes selector and five words", () => {
    const data = encodeQuoteCall(POOLS.ETH, 3n)
    expect(data.startsWith("0xc6a5026a")).toBe(true)
    expect(data.length).toBe(2 + 8 + 5 * 64)
    expect(data.slice(-64 * 3, -64 * 2)).toBe(word(3n).slice(2))
  })
  it("decodes the first word and rejects junk", () => {
    expect(decodeAmountOut(word(42n))).toBe(42n)
    expect(decodeAmountOut("0x")).toBeNull()
    expect(decodeAmountOut(word(0n))).toBeNull()
    expect(decodeAmountOut(undefined)).toBeNull()
  })
})

describe("getQuote", () => {
  it("labels a successful quote with source, chain and timestamp", async () => {
    const f = rpc({ result: word(4_676_173_701n) })
    const r = await getQuote("ETH", "3", { fetch: f as unknown as typeof fetch, now })
    expect(r).toEqual({
      ok: true,
      quote: {
        underlying: "ETH",
        amountIn: "3",
        amountOutUsdc: "4676.173701",
        usdcPerUnit: 4676.173701 / 3,
        source: "Uniswap v3 QuoterV2",
        chain: "Ethereum",
        pool: "WETH/USDC 0.05%",
        quotedAt: "2026-12-04T00:00:00.000Z",
      },
    })
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.method).toBe("eth_call")
  })
  it("says no_pool without calling the RPC", async () => {
    const f = rpc({})
    for (const u of ["SOL", "HYPE", "constructor"]) expect(await getQuote(u, "1", { fetch: f as unknown as typeof fetch })).toEqual({ ok: false, error: "no_pool" })
    expect(f).not.toHaveBeenCalled()
  })
  it("maps failures to fixed codes", async () => {
    const opts = (f: unknown) => ({ fetch: f as typeof fetch })
    expect(await getQuote("ETH", "0", opts(rpc({})))).toEqual({ ok: false, error: "invalid_amount" })
    expect(await getQuote("ETH", "1", opts(rpc({}, false)))).toEqual({ ok: false, error: "rpc_failed" })
    expect(await getQuote("ETH", "1", opts(rpc({ error: { message: "secret" } })))).toEqual({ ok: false, error: "rpc_failed" })
    expect(await getQuote("ETH", "1", opts(vi.fn().mockRejectedValue(new Error("down"))))).toEqual({ ok: false, error: "rpc_failed" })
    expect(await getQuote("ETH", "1", opts(rpc({ result: "0x" })))).toEqual({ ok: false, error: "bad_response" })
  })
})
