import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CHATS_KEY, createSession, getSessions, parseSessions, resetForTests, saveSession, updateSession, type Session } from "../chatStore.ts"
import type { Draft } from "../draft.ts"
import { attachSource, cleanSources, detachSource, intentWhy, isAttached, isAttachedSource, MAX_ATTACHED } from "./attach.ts"
import type { AttachedSource } from "./types.ts"

const eth: AttachedSource = {
  title: "ETH ETF outflows hit $400M as basis trades unwind",
  url: "https://www.coindesk.com/markets/2026/12/05/eth-etf-outflows",
  sourceName: "CoinDesk",
  excerpt: "Spot ether funds saw outflows.",
  publishedAt: "2026-12-05T08:00:00.000Z",
}
const sol: AttachedSource = { title: "Solana DEX volume climbs", url: "https://decrypt.co/1/solana", sourceName: "Decrypt" }

describe("isAttachedSource", () => {
  it("accepts a well-formed source on an allowed outlet", () => {
    expect(isAttachedSource(eth)).toBe(true)
    expect(isAttachedSource(sol)).toBe(true)
    expect(isAttachedSource({ ...eth, publishedAt: null })).toBe(true)
  })
  it("rejects links off the allowlist, script links, empty or oversized fields", () => {
    for (const bad of [
      { ...eth, url: "javascript:alert(1)" },
      { ...eth, url: "https://evil.example/a" },
      { ...eth, title: " " },
      { ...eth, title: "x".repeat(201) },
      { ...eth, excerpt: "x".repeat(601) },
      { ...eth, sourceName: 3 },
      { ...eth, publishedAt: 5 },
      null,
      "eth",
    ]) {
      expect(isAttachedSource(bad)).toBe(false)
    }
  })
  it("cleanSources keeps the good ones and reads anything else as none", () => {
    expect(cleanSources([eth, { ...eth, url: "https://evil.example" }, sol])).toEqual([eth, sol])
    expect(cleanSources("nope")).toEqual([])
  })
})

describe("attach and detach", () => {
  const s = createSession(1, "s1")
  it("pins a source once per article", () => {
    const a = attachSource(s, eth, 2)
    expect(a.sources).toEqual([eth])
    expect(a.updatedAt).toBe(2)
    expect(isAttached(a, `${eth.url}/?utm_source=x`)).toBe(true)
    expect(attachSource(a, { ...eth, url: `${eth.url}#x` }, 3)).toBe(a)
  })
  it("caps a session at five", () => {
    let x = s
    for (let i = 0; i < MAX_ATTACHED + 2; i++) x = attachSource(x, { ...sol, url: `https://decrypt.co/${i}/a` }, i)
    expect(x.sources).toHaveLength(MAX_ATTACHED)
  })
  it("refuses a malformed source", () => {
    expect(attachSource(s, { ...eth, url: "https://evil.example/a" }, 2)).toBe(s)
  })
  it("removes by link", () => {
    expect(detachSource(attachSource(attachSource(s, eth, 2), sol, 3), eth.url, 4).sources).toEqual([sol])
  })
})

describe("intentWhy", () => {
  const draft = { underlying: "ETH", driftBefore: 30 } as Draft
  it("names the drift and cites a source that mentions the underlying", () => {
    expect(intentWhy(draft, [sol, eth])).toBe("Why: drift +30.00% over the 2% threshold · citing CoinDesk: “ETH ETF outflows hit $400M as basis trades unwind” (Dec 5)")
  })
  it("leaves the citation out when no source is relevant", () => {
    expect(intentWhy(draft, [sol])).toBe("Why: drift +30.00% over the 2% threshold")
    expect(intentWhy(draft, [])).toBe("Why: drift +30.00% over the 2% threshold")
  })
})

describe("session persistence of sources", () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
    resetForTests()
  })
  afterEach(() => vi.unstubAllGlobals())

  it("survives a reload", () => {
    saveSession(createSession(1, "s1"))
    updateSession("s1", (x) => attachSource(x, eth, 2))
    resetForTests()
    expect(getSessions()[0].sources).toEqual([eth])
    updateSession("s1", (x) => detachSource(x, eth.url, 3))
    resetForTests()
    expect(getSessions()[0].sources).toEqual([])
  })

  it("drops tampered sources on read but keeps the session", () => {
    const tampered: Session = {
      ...createSession(1, "s1"),
      sources: [eth, { ...eth, url: "javascript:alert(1)" }],
      messages: [
        { id: "e", at: 1, role: "agent", kind: "explain", underlying: "ETH", source: "live", state: { status: "loading" }, sources: [{ ...sol, url: "https://evil.example" }] },
      ],
    }
    const [s] = parseSessions(JSON.stringify([tampered]))
    expect(s.sources).toEqual([eth])
    expect(s.messages[0]).toMatchObject({ kind: "explain", sources: [] })
    expect(parseSessions(JSON.stringify([{ ...tampered, sources: "x", messages: [] }]))[0].sources).toEqual([])
  })

  it("leaves an older session without sources untouched", () => {
    const old = createSession(1, "s1")
    store.set(CHATS_KEY, JSON.stringify([old]))
    expect(getSessions()[0]).toEqual(old)
  })
})
