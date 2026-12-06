import { describe, expect, it, vi } from "vitest"
import { handleDefi } from "../api/eth-read-route.ts"
import { amountsOf, readLpPositions } from "./defi.ts"

describe("Uniswap v3 amounts", () => {
  it("holds only token0 below the range, only token1 above it, and both inside", () => {
    expect(amountsOf(1000, 0.5, 1, 2)[1]).toBe(0)
    expect(amountsOf(1000, 3, 1, 2)[0]).toBe(0)
    const [a0, a1] = amountsOf(1000, 1.5, 1, 2)
    expect(a0).toBeCloseTo((1000 * 0.5) / 3, 9)
    expect(a1).toBeCloseTo(500, 9)
  })
})

describe("GET /api/defi", () => {
  const opts = { env: {}, fetch: vi.fn() as unknown as typeof fetch }
  it("refuses a bad address and an unknown path, and never reaches the network offline", async () => {
    expect(await handleDefi({ method: "GET", url: "/api/defi/lp?address=0xnope" }, opts)).toEqual({ status: 400, json: { ok: false, error: "invalid_address" } })
    expect((await handleDefi({ method: "GET", url: "/api/defi/other" }, opts)).status).toBe(404)
    expect((await handleDefi({ method: "POST", url: "/api/defi/aave" }, opts)).status).toBe(405)
    expect((await handleDefi({ method: "GET", url: "/api/defi/aave" }, { ...opts, offline: true })).status).toBe(502)
    expect(opts.fetch).not.toHaveBeenCalled()
  })

  it("answers rpc_failed when the node does, and an empty list for a wallet with no positions", async () => {
    const down = vi.fn(async () => new Response("", { status: 503 })) as unknown as typeof fetch
    expect(await readLpPositions("0x1111111111111111111111111111111111111111", { fetch: down })).toEqual({ ok: false, error: "rpc_failed" })
    // balanceOf = 0
    const zero = vi.fn(async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x" + "0".repeat(64) }))) as unknown as typeof fetch
    expect(await readLpPositions("0x1111111111111111111111111111111111111111", { fetch: zero })).toEqual({ ok: true, positions: [] })
  })
})
