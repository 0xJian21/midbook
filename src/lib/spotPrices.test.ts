import { describe, expect, it } from "vitest"
import { demoSpotMids, fetchSpotMids } from "./spotPrices"

const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
const signal = new AbortController().signal

describe("fetchSpotMids", () => {
  it("maps each USDC pair's base token to its underlying and prefers the mid", async () => {
    const meta = {
      tokens: [{ name: "USDC" }, { name: "UETH" }, { name: "HYPE" }, { name: "PURR" }],
      universe: [{ tokens: [1, 0] }, { tokens: [2, 0] }, { tokens: [3, 2] }, { tokens: [2, 0] }],
    }
    const ctxs = [
      { midPx: "3001.5", markPx: "3000" },
      { midPx: null, markPx: "49.9" },
      { midPx: "0.5", markPx: "0.5" },
      { midPx: "1", markPx: "1" },
    ]
    expect(await fetchSpotMids(signal, reply([meta, ctxs]))).toEqual({ ETH: 3001.5, HYPE: 49.9 })
  })

  it("reads each pair's context by its index, not its position in the universe", async () => {
    // Real shape: ctxs is indexed by the pair's @N index, so universe position 1 (HYPE, index 3) is not ctxs[1].
    const meta = {
      tokens: [{ name: "USDC" }, { name: "PURR" }, { name: "HYPE" }],
      universe: [
        { name: "PURR/USDC", index: 0, tokens: [1, 0] },
        { name: "@107", index: 3, tokens: [2, 0] },
      ],
    }
    const ctxs = [
      { coin: "PURR/USDC", midPx: "0.2", markPx: "0.2" },
      { coin: "@1", midPx: "0.05101", markPx: "0.05101" },
      { coin: "@2", midPx: "9", markPx: "9" },
      { coin: "@107", midPx: "65.4", markPx: "65.4" },
    ]
    expect(await fetchSpotMids(signal, reply([meta, ctxs]))).toMatchObject({ HYPE: 65.4 })
  })

  it("skips a pair whose context names a different coin", async () => {
    const meta = { tokens: [{ name: "USDC" }, { name: "HYPE" }], universe: [{ name: "@107", index: 0, tokens: [1, 0] }] }
    expect(await fetchSpotMids(signal, reply([meta, [{ coin: "@105", midPx: "0.05", markPx: "0.05" }]]))).toEqual({})
  })

  it("returns {} on an HTTP error, a malformed body or a network failure", async () => {
    expect(await fetchSpotMids(signal, reply({}, 500))).toEqual({})
    expect(await fetchSpotMids(signal, reply({ nope: true }))).toEqual({})
    expect(await fetchSpotMids(signal, (async () => Promise.reject(new Error("offline"))) as unknown as typeof fetch)).toEqual({})
  })

  it("skips prices that are not positive numbers", async () => {
    const meta = { tokens: [{ name: "USDC" }, { name: "HYPE" }], universe: [{ tokens: [1, 0] }] }
    expect(await fetchSpotMids(signal, reply([meta, [{ midPx: "0", markPx: "0" }]]))).toEqual({})
  })
})

describe("demoSpotMids", () => {
  it("sits 0.1% under each mark", () => {
    expect(demoSpotMids({ HYPE: { markPx: 50, funding: 0 } }).HYPE).toBeCloseTo(49.95, 8)
  })
})
