import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { describe, expect, it, vi } from "vitest"
import { closePosition, parseCoin } from "./hl-testnet-close.ts"

const USER = "0x2222222222222222222222222222222222222222"
const EXCHANGE = "https://api.hyperliquid-testnet.xyz/exchange"

function mockFetch(szi: string | null, mid = "100") {
  return vi.fn(async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string)
    if (url === EXCHANGE) {
      return new Response(JSON.stringify({ status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.15", avgPx: "100.2", oid: 77 } }] } } }))
    }
    if (body.type === "clearinghouseState") {
      return new Response(JSON.stringify({ assetPositions: szi === null ? [] : [{ position: { coin: "SOL", szi } }] }))
    }
    if (body.type === "meta") return new Response(JSON.stringify({ universe: [{ name: "BTC", szDecimals: 5 }, { name: "SOL", szDecimals: 2 }] }))
    return new Response(JSON.stringify({ SOL: mid }))
  })
}

const key = generatePrivateKey()
const deps = (fetch: ReturnType<typeof mockFetch>, user: string | undefined) => ({
  user,
  signer: privateKeyToAccount(key),
  fetch: fetch as unknown as typeof globalThis.fetch,
  now: () => 1796334256820,
})

describe("hl-testnet-close", () => {
  it("closes a short with one reduce-only IOC buy and prints only the outcome", async () => {
    const f = mockFetch("-0.15")
    const lines = await closePosition("SOL", deps(f, USER))
    expect(lines).toEqual(["order id: 77", "status: filled", "filled size: 0.15", "average price: 100.2"])
    const posts = f.mock.calls.filter(([url]) => url === EXCHANGE)
    expect(posts).toHaveLength(1)
    const sent = JSON.parse((posts[0][1] as RequestInit).body as string).action
    expect(sent.orders[0]).toEqual({ a: 1, b: true, p: "101", s: "0.15", r: true, t: { limit: { tif: "Ioc" } } })
    const out = lines.join("\n")
    expect(out).not.toMatch(/0x[0-9a-fA-F]{6,}/)
    expect(out).not.toContain(key.slice(2))
  })

  it("closes a long with a reduce-only sell", async () => {
    const f = mockFetch("0.15")
    await closePosition("SOL", deps(f, USER))
    const sent = JSON.parse((f.mock.calls.find(([url]) => url === EXCHANGE)![1] as RequestInit).body as string).action
    expect(sent.orders[0]).toMatchObject({ b: false, p: "99", r: true })
  })

  it("does nothing without a position, over the cap, or without the master address", async () => {
    for (const [f, user, expected] of [
      [mockFetch(null), USER, "no open SOL position"],
      [mockFetch("-10"), USER, "refused: closing costs more than the $500 per-order cap"],
      // A sell can fill above its 99 limit, up to the 100 mid: 5.04 x 100 is over the cap.
      [mockFetch("5.04"), USER, "refused: closing costs more than the $500 per-order cap"],
      [mockFetch("-0.15"), undefined, "refused: HL_TESTNET_MASTER_ADDRESS is not set to an address"],
    ] as const) {
      expect(await closePosition("SOL", deps(f, user))).toEqual([expected])
      expect(f.mock.calls.some(([url]) => url === EXCHANGE)).toBe(false)
    }
  })

  it("needs a plain coin name", () => {
    expect(parseCoin(["--coin", "SOL"])).toBe("SOL")
    expect(() => parseCoin([])).toThrow("usage:")
    expect(() => parseCoin(["--coin", "SOL; rm"])).toThrow("usage:")
  })
})
