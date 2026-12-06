import { describe, expect, it } from "vitest"
import { DEFAULT_PERMISSIONS } from "../../src/lib/permissions.ts"
import { parseChatBody } from "./chat-route.ts"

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
