import { describe, expect, it, vi } from "vitest"
import { displayName, fetchAgentEns, fetchEnsIdentity } from "./ens.ts"

const reply = (json: unknown) => vi.fn(async () => ({ json: async () => json }) as Response) as unknown as typeof fetch

describe("fetchEnsIdentity", () => {
  it("returns the name and avatar", async () => {
    expect(await fetchEnsIdentity("0xabc", reply({ ok: true, name: "a.eth", avatar: "https://x.example/a.png" }))).toEqual({ name: "a.eth", avatar: "https://x.example/a.png" })
  })
  it("returns the name without an avatar when it is absent or not https", async () => {
    expect(await fetchEnsIdentity("0xabc", reply({ ok: true, name: "a.eth", avatar: null }))).toEqual({ name: "a.eth", avatar: null })
    expect(await fetchEnsIdentity("0xabc", reply({ ok: true, name: "a.eth", avatar: "javascript:1" }))).toEqual({ name: "a.eth", avatar: null })
  })
  it("returns null for no name, a failure or junk", async () => {
    expect(await fetchEnsIdentity("0xabc", reply({ ok: true, name: null, avatar: null }))).toBeNull()
    expect(await fetchEnsIdentity("0xabc", reply({ ok: false }))).toBeNull()
    expect(await fetchEnsIdentity("0xabc", reply("nope"))).toBeNull()
    expect(await fetchAgentEns(vi.fn(async () => Promise.reject(new Error("x"))) as unknown as typeof fetch)).toBeNull()
  })
})

describe("displayName", () => {
  it("falls back to the short address", () => {
    const short = (a: string) => a.slice(0, 4)
    expect(displayName("0xabcdef", { name: "a.eth", avatar: null }, short)).toBe("a.eth")
    expect(displayName("0xabcdef", null, short)).toBe("0xab")
    expect(displayName("0xabcdef", undefined, short)).toBe("0xab")
  })
})
