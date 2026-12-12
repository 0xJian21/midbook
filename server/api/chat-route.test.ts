import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_PERMISSIONS } from "../../src/lib/permissions.ts"
import { handleChatHttp, parseChatBody, resetChatForTests } from "./chat-route.ts"

const ok = { sessionId: "s-1", turns: [{ role: "user", content: "hedge my ETH" }], context: { address: null, attachments: [], rules: {} } }

describe("parseChatBody", () => {
  it("rebuilds a valid body and cleans the rules to the server's caps", () => {
    const b = parseChatBody({ ...ok, context: { ...ok.context, rules: { maxOrderUsd: 1e9, driftPct: 3 }, extra: "x" } })!
    expect(b.context.rules.maxOrderUsd).toBe(DEFAULT_PERMISSIONS.maxOrderUsd)
    expect(b.context.rules.driftPct).toBe(3)
    expect(Object.keys(b.context)).toEqual(["address", "attachments", "rules"])
  })

  it("keeps known attachments only, with https news links", () => {
    const b = parseChatBody({ ...ok, context: { ...ok.context, attachments: [{ kind: "market", question: "BTC above 100k?", outcome: "Yes", price: 0.2 }] } })!
    expect(b.context.attachments).toEqual([{ kind: "market", question: "BTC above 100k?", outcome: "Yes", price: 0.2 }])
    expect(parseChatBody({ ...ok, context: { ...ok.context, attachments: [{ kind: "news", title: "t", sourceName: "s", url: "http://x" }] } })).toBeNull()
    expect(parseChatBody({ ...ok, context: { ...ok.context, attachments: [{ kind: "script" }] } })).toBeNull()
  })

  it("refuses bad shapes", () => {
    expect(parseChatBody({ ...ok, sessionId: "../x" })).toBeNull()
    expect(parseChatBody({ ...ok, turns: [] })).toBeNull()
    expect(parseChatBody({ ...ok, turns: [{ role: "system", content: "x" }] })).toBeNull()
    expect(parseChatBody({ ...ok, turns: [{ role: "user", content: "x".repeat(4001) }] })).toBeNull()
    expect(parseChatBody({ ...ok, turns: [{ role: "assistant", content: "x" }] })).toBeNull()
    expect(parseChatBody({ ...ok, context: { ...ok.context, address: "0x123" } })).toBeNull()
  })
})

describe("handleChatHttp token caps", () => {
  const origin = "http://localhost:5173"
  let server: Server
  let port: number
  let release: () => void = () => {}
  let gate: Promise<void> = Promise.resolve()
  const modelCalls = vi.fn()
  // An OpenRouter stand-in: one plain answer per call, 1000 tokens each, held until `release` when gated.
  const fakeFetch = (async () => {
    modelCalls()
    await gate
    return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }], usage: { total_tokens: 1000 } }), { status: 200 })
  }) as typeof fetch
  const env = { OPENROUTER_API_KEY: "test-key", MIDBOOK_CHAT_RATE_LIMIT: "100", MIDBOOK_CHAT_SESSION_TOKENS: "1500", MIDBOOK_CHAT_IP_TOKENS: "2500" }

  beforeEach(async () => {
    resetChatForTests()
    modelCalls.mockClear()
    server = createServer((req, res) => void handleChatHttp(req, res, { env, fetch: fakeFetch }))
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r))
    port = (server.address() as AddressInfo).port
  })
  afterEach(() => new Promise((r) => server.close(r)))

  const turn = async (sessionId: string) => {
    const res = await fetch(`http://127.0.0.1:${port}/api/chat`, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ ...ok, sessionId }) })
    return { status: res.status, body: await res.text() }
  }

  it("refuses a session once it has spent its cap", async () => {
    expect((await turn("a")).status).toBe(200)
    expect((await turn("a")).status).toBe(200)
    expect(await turn("a")).toEqual({ status: 429, body: JSON.stringify({ ok: false, error: "token_cap" }) })
    expect(modelCalls).toHaveBeenCalledTimes(2)
  })

  it("caps one IP across fresh session ids", async () => {
    for (const id of ["a", "b", "c"]) expect((await turn(id)).status).toBe(200)
    expect((await turn("d")).status).toBe(429)
    expect(modelCalls).toHaveBeenCalledTimes(3)
  })

  it("reserves the budget so parallel turns on one session cannot both spend it", async () => {
    gate = new Promise((r) => (release = r))
    const first = turn("a")
    await vi.waitFor(() => expect(modelCalls).toHaveBeenCalledTimes(1))
    expect((await turn("a")).status).toBe(429)
    release()
    expect((await first).status).toBe(200)
    gate = Promise.resolve()
  })
})
