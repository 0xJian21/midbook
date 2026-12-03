import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { decide, draftHedgeFix } from "./draft"
import { DRAFTS_KEY, loadDrafts, saveDrafts } from "./draftStore"
import { groupLegs } from "./hedge"

const NOW = Date.UTC(2026, 11, 4, 12)

const [g] = groupLegs(
  [
    {
      coin: "ETH",
      szi: "-0.07",
      entryPx: "1",
      positionValue: "210",
      unrealizedPnl: "0",
      leverage: { type: "cross", value: 3 },
      liquidationPx: null,
    },
  ],
  [{ coin: "UETH", total: "0.1", hold: "0" }],
  { ETH: { markPx: 3000, funding: 0 } },
)
const drafted = draftHedgeFix(g, undefined, undefined, NOW)!
const approved = decide(drafted, "approved", NOW + 1000)

let store: Map<string, string>
beforeEach(() => {
  store = new Map()
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe("draftStore", () => {
  it("round-trips decided drafts per scope", () => {
    saveDrafts("0xabc", { ETH: approved })
    expect(loadDrafts("0xabc")).toEqual({ ETH: approved })
    expect(loadDrafts("demo")).toEqual({})
  })
  it("keeps decidedAt, and still loads an old record without it", () => {
    saveDrafts("demo", { ETH: approved })
    expect(loadDrafts("demo").ETH.decidedAt).toBe(NOW + 1000)
    const { decidedAt: _gone, ...old } = approved
    store.set(DRAFTS_KEY, JSON.stringify({ demo: { ETH: old } }))
    expect(loadDrafts("demo")).toEqual({ ETH: old })
  })
  it("ignores a record whose decidedAt is not a finite number", () => {
    store.set(DRAFTS_KEY, JSON.stringify({ demo: { ETH: { ...approved, decidedAt: "soon" } } }))
    expect(loadDrafts("demo")).toEqual({})
  })
  it("does not store a draft that is still undecided", () => {
    saveDrafts("demo", { ETH: drafted })
    expect(loadDrafts("demo")).toEqual({})
  })
  it("ignores corrupt JSON and wrong shapes without throwing", () => {
    store.set(DRAFTS_KEY, "{not json")
    expect(loadDrafts("demo")).toEqual({})
    store.set(DRAFTS_KEY, JSON.stringify({ demo: { ETH: { status: "approved" }, SOL: 5 } }))
    expect(loadDrafts("demo")).toEqual({})
    store.set(DRAFTS_KEY, JSON.stringify([1, 2]))
    expect(loadDrafts("demo")).toEqual({})
  })
  it("ignores an approved draft whose decision is a deny", () => {
    const tampered = { ...approved, decision: { kind: "deny", reason: "over_order_cap", message: "No action taken: x" } }
    store.set(DRAFTS_KEY, JSON.stringify({ demo: { ETH: tampered } }))
    expect(loadDrafts("demo")).toEqual({})
  })
})
