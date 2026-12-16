import { describe, expect, it } from "vitest"
import { addAddress, DEMO_LP_WALLET, DEMO_WALLET, DUPLICATE_ADDRESS, hideDemos, isDemoAddress, parseWatchlist, removeAddress, setIncluded, setLabel } from "./watchlist"

const A = "0x" + "a".repeat(40)
const B = "0x" + "b".repeat(40)

describe("addAddress", () => {
  it("accepts 0x plus 40 hex characters, ticked by default", () => {
    expect(addAddress([], A)).toEqual({ ok: true, list: [{ address: A, included: true }] })
  })

  it("trims surrounding whitespace", () => {
    expect(addAddress([], `  ${A}\n`)).toMatchObject({ ok: true })
  })

  it.each(["", "0x123", "a".repeat(40), "0x" + "g".repeat(40), "0x" + "a".repeat(41), "0X" + "a".repeat(40)])(
    "rejects %j",
    (bad) => {
      expect(addAddress([], bad)).toEqual({ ok: false, error: expect.stringContaining("Invalid address") })
    },
  )

  it("refuses a case-insensitive duplicate with a message, leaving the saved form and tick state alone", () => {
    const saved = [{ address: "0x" + "aB".repeat(20), included: false }]
    const r = addAddress(saved, "0x" + "Ab".repeat(20))
    expect(r).toEqual({ ok: false, error: DUPLICATE_ADDRESS })
    expect(DUPLICATE_ADDRESS).toBe("Already in your watchlist")
  })
})

describe("removeAddress and setIncluded", () => {
  const list = [
    { address: A, included: true },
    { address: B, included: true },
  ]
  it("removes by address, ignoring case", () => {
    expect(removeAddress(list, A.toUpperCase().replace("0X", "0x"))).toEqual([list[1]])
  })
  it("removing the last address gives an empty list", () => {
    expect(removeAddress([list[0]], A)).toEqual([])
  })
  it("toggles one address only", () => {
    expect(setIncluded(list, B, false)).toEqual([list[0], { address: B, included: false }])
  })
})

describe("parseWatchlist", () => {
  it("reads a stored list", () => {
    expect(parseWatchlist(JSON.stringify([{ address: A, included: false }]))).toEqual([{ address: A, included: false }])
  })
  it("returns an empty list for null, bad JSON or the wrong shape", () => {
    expect(parseWatchlist(null)).toEqual([])
    expect(parseWatchlist("{")).toEqual([])
    expect(parseWatchlist('{"a":1}')).toEqual([])
  })
  it("drops invalid entries and case-duplicates", () => {
    const raw = JSON.stringify([
      { address: "nope", included: true },
      { address: A, included: true },
      { address: A.toUpperCase().replace("0X", "0x"), included: false },
      { address: B, included: "yes" },
    ])
    expect(parseWatchlist(raw)).toEqual([{ address: A, included: true }])
  })
  it("stores the trimmed address, never the padded stored string", () => {
    expect(parseWatchlist(JSON.stringify([{ address: ` ${A}\n`, included: false }]))).toEqual([
      { address: A, included: false },
    ])
  })
})

describe("aliases and demo hiding", () => {
  const list = [{ address: "0x" + "1".repeat(40), included: true, label: "alice.eth" }]
  it("setLabel saves at most 24 characters and a blank label clears it", () => {
    expect(setLabel(list, list[0].address, "Main book")[0].label).toBe("Main book")
    expect(setLabel(list, list[0].address, "x".repeat(40))[0].label).toHaveLength(24)
    expect(setLabel(list, list[0].address, "  ")[0]).toEqual({ address: list[0].address, included: true })
  })
  it("hideDemos unticks the demo wallets and keeps the rest", () => {
    const mixed = [{ address: DEMO_WALLET, included: true }, { address: DEMO_LP_WALLET, included: true }, { address: list[0].address, included: true }]
    const hidden = hideDemos(mixed)
    expect(hidden.filter((e) => isDemoAddress(e.address)).every((e) => !e.included)).toBe(true)
    expect(hidden.at(-1)?.included).toBe(true)
    expect(hidden).toHaveLength(mixed.length)
  })
})
