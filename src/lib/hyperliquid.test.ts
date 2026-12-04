import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchHistory } from "./hyperliquid"
import { sumPoints, dailyPoints } from "./history"

const now = new Date(2026, 11, 10, 15).getTime()
const t = new Date(2026, 11, 9, 12).getTime()

afterEach(() => vi.unstubAllGlobals())

function stub(handlers: Record<string, unknown>) {
  const types: string[] = []
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { type: string }
    types.push(body.type)
    return { ok: true, json: async () => handlers[body.type] }
  })
  return types
}

describe("fetchHistory", () => {
  it("reads funding, fills and spotMeta from the public info API and attributes a spot fee", async () => {
    const types = stub({
      userFunding: [{ time: t, hash: "0x", delta: { type: "funding", coin: "ETH", usdc: "2.5", szi: "-1", fundingRate: "0.0001" } }],
      userFills: [
        { time: t, coin: "@5", fee: "1", feeToken: "USDC" },
        { time: t, coin: "ETH", fee: "0.5", feeToken: "USDC" },
      ],
      spotMeta: { tokens: [{ name: "USDC" }, { name: "UETH" }], universe: [{ name: "@0", tokens: [0, 0] }, { name: "@1", tokens: [1, 0] }, { name: "@2", tokens: [1, 0] }, { name: "@3", tokens: [1, 0] }, { name: "@4", tokens: [1, 0] }, { name: "@5", tokens: [1, 0] }] },
    })
    const h = await fetchHistory("0x1", new AbortController().signal, now)
    expect(types.sort()).toEqual(["spotMeta", "userFills", "userFunding"])
    expect(h.fees.map((f) => f.coin)).toEqual(["ETH", "ETH"])
    expect(sumPoints(dailyPoints(h, "All")!)).toEqual({ funding: 2.5, lending: null, fees: 1.5 })
  })
  it("skips spotMeta when there is no spot fill, and never calls portfolio or borrowLendUserState", async () => {
    const types = stub({ userFunding: [], userFills: [{ time: t, coin: "ETH", fee: "1", feeToken: "USDC" }] })
    await fetchHistory("0x1", new AbortController().signal, now)
    expect(types.sort()).toEqual(["userFills", "userFunding"])
  })
})
