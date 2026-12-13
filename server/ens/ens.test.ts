import { describe, expect, it, vi } from "vitest"
import { AGENT_LABEL, UNIVERSAL_RESOLVER, agentIdentity, dnsEncode, encodeReverse, isDisplayableName, namehash, resolveIdentity, resolveName, safeAvatarUrl } from "./ens.ts"

const ADDR = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
const OTHER = "0x" + "11".repeat(20)
const w = (n: number | bigint) => BigInt(n).toString(16).padStart(64, "0")
const tail = (s: string | Uint8Array) => {
  const b = typeof s === "string" ? new TextEncoder().encode(s) : s
  return w(b.length) + Buffer.from(b).toString("hex").padEnd(Math.ceil(b.length / 32) * 64, "0")
}
const hexOf = (h: string) => Buffer.from(h, "hex")
const pad = (a: string) => w(BigInt(a))

// reverse() returns (string, address, address)
const reverseReply = (name: string) => "0x" + w(96) + pad(UNIVERSAL_RESOLVER) + pad(UNIVERSAL_RESOLVER) + tail(name)
// resolve() returns (bytes, address)
const resolveReply = (inner: string) => "0x" + w(64) + pad(UNIVERSAL_RESOLVER) + tail(hexOf(inner))
const addrReply = (a: string) => resolveReply(pad(a))
const textReply = (s: string) => resolveReply(w(32) + tail(s))

type Sel = "reverse" | "addr" | "text"
// Tells the three calls apart by the function selector inside the eth_call data.
function rpc(handlers: Partial<Record<Sel, () => object>>) {
  return vi.fn(async (_url: unknown, init?: RequestInit) => {
    const data: string = JSON.parse(String(init?.body)).params[0].data
    const reverse = data.slice(2, 10) === encodeReverse(ADDR).slice(2, 10)
    // resolve(bytes,bytes) embeds the inner call: text(bytes32,string) is 59d1d43c, addr(bytes32) is 3b3b57de.
    const kind: Sel = reverse ? "reverse" : data.includes("59d1d43c") ? "text" : "addr"
    const body = handlers[kind]?.() ?? { error: { code: 3, message: "execution reverted" } }
    return { ok: true, json: async () => ({ jsonrpc: "2.0", id: 1, ...body }) } as Response
  })
}

const ok = (result: string) => () => ({ result })
const deps = (f: ReturnType<typeof rpc>) => ({ fetch: f as unknown as typeof fetch })

describe("encoding", () => {
  it("namehash matches the ENS spec vectors", () => {
    expect(Buffer.from(namehash("")).toString("hex")).toBe("0".repeat(64))
    expect(Buffer.from(namehash("eth")).toString("hex")).toBe("93cdeb708b7545dc668eb9280176169d1c33cfd8ed6f04690a0bcc88a93fc4ae")
    expect(Buffer.from(namehash("foo.eth")).toString("hex")).toBe("de9b09fd7c5f901e23a3f19fecc54828e9c848539801e86591bd9801b019f84f")
  })
  it("dns-encodes a name", () => {
    expect(Buffer.from(dnsEncode("a.eth")).toString("hex")).toBe("01610365746800")
  })
  it("calls the verified Universal Resolver with reverse(bytes,uint256) for coin type 60", () => {
    const d = encodeReverse(ADDR)
    expect(d.startsWith("0x")).toBe(true)
    expect(d).toContain(w(60) + w(20))
    expect(d.endsWith(ADDR.slice(2).toLowerCase() + "0".repeat(24))).toBe(true)
  })
})

describe("resolveIdentity", () => {
  it("returns the primary name and avatar when the forward check passes", async () => {
    const f = rpc({ reverse: ok(reverseReply("vitalik.eth")), addr: ok(addrReply(ADDR)), text: ok(textReply("https://img.example/v.png")) })
    expect(await resolveIdentity(ADDR, deps(f))).toEqual({ ok: true, identity: { name: "vitalik.eth", avatar: "https://img.example/v.png" } })
    expect(JSON.parse(String(f.mock.calls[0][1]?.body)).params[0].to).toBe(UNIVERSAL_RESOLVER)
  })
  it("returns the name with no avatar when the record is empty, missing or unsafe", async () => {
    for (const text of [ok(textReply("")), undefined, ok(textReply("ipfs://Qm123")), ok(textReply("http://x.example/a.png")), ok(textReply("eip155:1/erc721:0x1/1"))]) {
      const f = rpc({ reverse: ok(reverseReply("vitalik.eth")), addr: ok(addrReply(ADDR)), text })
      expect(await resolveIdentity(ADDR, deps(f))).toEqual({ ok: true, identity: { name: "vitalik.eth", avatar: null } })
    }
  })
  it("shows no name when the forward address differs", async () => {
    const f = rpc({ reverse: ok(reverseReply("evil.eth")), addr: ok(addrReply(OTHER)) })
    expect(await resolveIdentity(ADDR, deps(f))).toEqual({ ok: true, identity: null })
  })
  it("shows no name when the forward lookup has no address or fails", async () => {
    expect(await resolveIdentity(ADDR, deps(rpc({ reverse: ok(reverseReply("a.eth")), addr: ok(addrReply("0x" + "0".repeat(40))) })))).toEqual({ ok: true, identity: null })
    expect(await resolveIdentity(ADDR, deps(rpc({ reverse: ok(reverseReply("a.eth")) })))).toEqual({ ok: true, identity: null })
  })
  it("shows no name when there is no primary name (revert or empty)", async () => {
    expect(await resolveIdentity(ADDR, deps(rpc({})))).toEqual({ ok: true, identity: null })
    expect(await resolveIdentity(ADDR, deps(rpc({ reverse: ok(reverseReply("")) })))).toEqual({ ok: true, identity: null })
  })
  it("rejects names that are not displayable", async () => {
    for (const n of ["Vitalik.eth", "a b.eth", "nodot", "a..eth", "x\u0000y.eth"]) {
      expect(await resolveIdentity(ADDR, deps(rpc({ reverse: ok(reverseReply(n)), addr: ok(addrReply(ADDR)) })))).toEqual({ ok: true, identity: null })
    }
  })
  it("reports a failed RPC and never throws", async () => {
    const down = vi.fn(async () => {
      throw new Error("network")
    })
    expect(await resolveIdentity(ADDR, { fetch: down as unknown as typeof fetch })).toEqual({ ok: false })
    const bad = vi.fn(async () => ({ ok: false, json: async () => ({}) }) as Response)
    expect(await resolveIdentity(ADDR, { fetch: bad as unknown as typeof fetch })).toEqual({ ok: false })
    expect(await resolveIdentity(ADDR, deps(rpc({ reverse: ok("0x1234") })))).toEqual({ ok: true, identity: null })
  })
})

describe("resolveName and agentIdentity", () => {
  it("keeps the Midbook label when MIDBOOK_AGENT_ENS is unset", async () => {
    const f = rpc({})
    expect(await agentIdentity({}, deps(f))).toEqual({ label: AGENT_LABEL, ens: null })
    expect(f).not.toHaveBeenCalled()
  })
  it("returns the ENS name when it resolves", async () => {
    const f = rpc({ addr: ok(addrReply(OTHER)), text: ok(textReply("https://img.example/a.png")) })
    const v = "https://img.example/a.png"
    expect(await agentIdentity({ MIDBOOK_AGENT_ENS: " Midbook.eth " }, deps(f))).toEqual({
      label: "Midbook",
      ens: { name: "midbook.eth", avatar: v, network: "mainnet", records: { description: v, url: v, permissions: v }, address: OTHER },
    })
  })
  it("reads the agent's testnet subname and its text records on Sepolia", async () => {
    const f = rpc({ addr: ok(addrReply(OTHER)), text: ok(textReply("Watches and hedges basis trades.")) })
    const r = await agentIdentity({ MIDBOOK_AGENT_ENS: "agent.midbook.eth", MIDBOOK_AGENT_ENS_CHAIN: "sepolia" }, deps(f))
    expect(r.ens).toMatchObject({ name: "agent.midbook.eth", network: "sepolia", records: { description: "Watches and hedges basis trades." } })
    expect(f.mock.calls.every(([url]) => url === "https://ethereum-sepolia-rpc.publicnode.com")).toBe(true)
  })
  it("falls back to the label when the name does not resolve or the RPC fails", async () => {
    expect((await agentIdentity({ MIDBOOK_AGENT_ENS: "nobody.eth" }, deps(rpc({ addr: ok(addrReply("0x" + "0".repeat(40))) })))).ens).toBeNull()
    const down = vi.fn(async () => {
      throw new Error("x")
    })
    expect(await resolveName("a.eth", { fetch: down as unknown as typeof fetch })).toEqual({ ok: false })
    expect((await agentIdentity({ MIDBOOK_AGENT_ENS: "a.eth" }, { fetch: down as unknown as typeof fetch })).ens).toBeNull()
  })
})

describe("helpers", () => {
  it("only https avatars are kept", () => {
    expect(safeAvatarUrl("https://a.example/x.png")).toBe("https://a.example/x.png")
    for (const u of [null, "", "javascript:alert(1)", "data:image/png;base64,AA", "ipfs://x", "https://u:p@a.example/x"]) expect(safeAvatarUrl(u)).toBeNull()
  })
  it("isDisplayableName", () => {
    expect(isDisplayableName("vitalik.eth")).toBe(true)
    expect(isDisplayableName("sub.name.eth")).toBe(true)
  })
})
