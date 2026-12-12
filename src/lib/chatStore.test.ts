import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  CHATS_KEY,
  MAX_SESSIONS,
  addMessage,
  createSession,
  deleteStored,
  findSession,
  getSessions,
  parseSessions,
  renameStored,
  resetForTests,
  saveSession,
  titleFor,
  updateSession,
  upsertSession,
  type CheckMessage,
  type TrendsMessage,
  type Session,
} from "./chatStore"

const A = "0x2222222222222222222222222222222222222222"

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

const user = (text: string, at = 1) => ({ id: `u${at}`, at, role: "user" as const, text })

describe("titleFor", () => {
  it("names an address chat without showing the address", () => {
    expect(titleFor(`please check ${A}`)).toBe("Wallet check")
  })
  it("names the demo chat", () => {
    expect(titleFor("Show me the demo portfolio")).toBe("Demo portfolio")
  })
  it("uses the first words of anything else, trimmed", () => {
    expect(titleFor("  How do   approvals work?  ")).toBe("How do approvals work?")
    const long = titleFor("a".repeat(100))
    expect(long.length).toBe(48)
    expect(long.endsWith("…")).toBe(true)
    expect(titleFor("   ")).toBe("New chat")
  })
})

describe("sessions", () => {
  it("creates an empty session titled New chat", () => {
    const s = createSession(5, "abc")
    expect(s).toEqual({ id: "abc", title: "New chat", createdAt: 5, updatedAt: 5, messages: [] })
  })

  it("takes the title from the first user message only", () => {
    let s = createSession(1, "s")
    s = addMessage(s, user(A, 2), 2)
    expect(s.title).toBe("Wallet check")
    s = addMessage(s, user("explain", 3), 3)
    expect(s.title).toBe("Wallet check")
    expect(s.updatedAt).toBe(3)
    expect(s.messages).toHaveLength(2)
  })

  it("persists, reloads, renames and deletes", () => {
    saveSession(addMessage(createSession(1, "one"), user("hello", 1), 1))
    saveSession(addMessage(createSession(2, "two"), user(A, 2), 2))
    expect(JSON.parse(store.get(CHATS_KEY)!)).toHaveLength(2)

    resetForTests()
    expect(getSessions().map((s) => s.id)).toEqual(["two", "one"])

    renameStored("one", "  My   hedge ")
    expect(findSession("one")?.title).toBe("My hedge")
    // A renamed chat keeps its name.
    updateSession("one", (s) => addMessage(s, user("other words", 9), 9))
    expect(findSession("one")?.title).toBe("My hedge")
    // A blank rename is ignored.
    renameStored("one", "   ")
    expect(findSession("one")?.title).toBe("My hedge")

    deleteStored("two")
    resetForTests()
    expect(getSessions().map((s) => s.id)).toEqual(["one"])
    // An update to a deleted session does not bring it back.
    updateSession("two", (s) => s)
    expect(findSession("two")).toBeUndefined()
  })

  it("puts the touched session first and caps the list", () => {
    let list: Session[] = []
    for (let i = 0; i < MAX_SESSIONS + 5; i++) list = upsertSession(list, createSession(i, `s${i}`))
    expect(list).toHaveLength(MAX_SESSIONS)
    expect(list[0].id).toBe(`s${MAX_SESSIONS + 4}`)
    list = upsertSession(list, list[10])
    expect(list[0].id).toBe(`s${MAX_SESSIONS + 4 - 10}`)
  })
})

describe("parseSessions", () => {
  it("drops corrupt storage and records that are not sessions", () => {
    expect(parseSessions("not json")).toEqual([])
    expect(parseSessions('{"a":1}')).toEqual([])
    const good = createSession(1, "ok")
    const bad = { ...createSession(2, "bad"), messages: [{ role: "agent", kind: "nope", id: "x", at: 1 }] }
    expect(parseSessions(JSON.stringify([good, bad, null, 7])).map((s) => s.id)).toEqual(["ok"])
  })

  it("settles a check that was running when the page closed", () => {
    const running: CheckMessage = {
      id: "c",
      at: 1,
      role: "agent",
      kind: "check",
      target: { kind: "demo" },
      status: "running",
      steps: [],
    }
    const s = { ...createSession(1, "r"), messages: [running] }
    const [back] = parseSessions(JSON.stringify([s]))
    expect(back.messages[0]).toMatchObject({ kind: "check", status: "error" })
  })

  it("keeps a trends turn and settles one that was running when the page closed", () => {
    const done: TrendsMessage = { id: "d", at: 1, role: "agent", kind: "trends", source: "demo", status: "done", suggestions: [] }
    const running: TrendsMessage = { ...done, id: "r", status: "running" }
    const s = { ...createSession(1, "t"), messages: [done, running] }
    const [back] = parseSessions(JSON.stringify([s]))
    expect(back.messages[0]).toEqual(done)
    expect(back.messages[1]).toMatchObject({ kind: "trends", status: "error", error: expect.stringContaining("page reload") })
    const broken = { ...createSession(2, "b"), messages: [{ ...done, suggestions: "x" }] }
    expect(parseSessions(JSON.stringify([broken]))).toEqual([])
  })

  it("drops a stored trends turn whose market link is not a Polymarket event URL", () => {
    const market = { id: "1", question: "ETH above $4,000?", slug: "eth-4000", url: "https://polymarket.com/event/eth-4000", outcomes: [{ name: "Yes", price: 0.2 }, { name: "No", price: 0.8 }], volume24h: 1, endDate: null, underlying: "ETH" }
    const turn = (url: string) => ({ id: "d", at: 1, role: "agent", kind: "trends", source: "demo", status: "done", suggestions: [{ id: "s", market: { ...market, url } }] })
    expect(parseSessions(JSON.stringify([{ ...createSession(1, "ok"), messages: [turn(market.url)] }]))).toHaveLength(1)
    expect(parseSessions(JSON.stringify([{ ...createSession(2, "bad"), messages: [turn("javascript:alert(1)")] }]))).toEqual([])
  })

  it("never stores an approval token", () => {
    saveSession(addMessage(createSession(1, "t"), user(A, 1), 1))
    expect(store.get(CHATS_KEY)).not.toMatch(/token|approval/i)
  })
})
