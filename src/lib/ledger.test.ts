import { describe, expect, it } from "vitest"
import type { Session } from "./chatStore"
import { ledgerEvent, trailHash, trailOf } from "./ledger"
import { DEFAULT_PERMISSIONS } from "./permissions"

const NEWS = { kind: "news" as const, title: "BTC slides", sourceName: "CoinDesk", url: "https://www.coindesk.com/x" }
const session: Session = {
  id: "s1",
  title: "t",
  createdAt: 1,
  updatedAt: 1,
  messages: [
    { id: "u1", at: 1, role: "user", text: "what now", attachments: [NEWS, { kind: "market", id: "m", question: "BTC below 80k?", outcome: "Yes", price: 0.25, url: "https://polymarket.com/event/x" }] },
    {
      id: "a1",
      at: 2,
      role: "agent",
      kind: "agent",
      status: "done",
      steps: [
        { id: "t1", title: "Read Hyperliquid positions", status: "ok", result: "7 perps" },
        { id: "t2", title: "Read news", status: "error" },
      ],
      answer: "Hedge it",
    },
  ],
}

describe("the agent ledger", () => {
  it("collects the news cited, markets read, tool reads and the permission in force", () => {
    const t = trailOf(session, DEFAULT_PERMISSIONS)
    expect(t.news).toEqual([{ source: "CoinDesk", title: "BTC slides", url: NEWS.url }])
    expect(t.markets).toEqual([{ question: "BTC below 80k?", outcome: "Yes", price: 0.25 }])
    // A failed tool read is not part of what the agent acted on.
    expect(t.tools).toEqual(["Read Hyperliquid positions: 7 perps"])
    expect(t.permission.maxOrderUsd).toBe(DEFAULT_PERMISSIONS.maxOrderUsd)
  })

  it("puts only the hash and counts on Hedera, and the hash ignores key order", async () => {
    const t = trailOf(session, DEFAULT_PERMISSIONS)
    const e = await ledgerEvent(t)
    expect(e).toMatchObject({ type: "session_ledger", sessionId: "s1", news: 1, markets: 1, tools: 1 })
    expect(e.trailHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(e)).not.toContain("coindesk")
    const reordered = { permission: t.permission, intents: t.intents, tools: t.tools, markets: t.markets, news: t.news, sessionId: t.sessionId }
    expect(await trailHash(reordered)).toBe(e.trailHash)
    expect(await trailHash({ ...t, tools: [] })).not.toBe(e.trailHash)
  })
})
