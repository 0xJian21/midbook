import { beforeEach, describe, expect, it } from "vitest"
import { DEFAULT_PERMISSIONS } from "../../src/lib/permissions.ts"
import { modelOf, resetChatCachesForTests, runChat, systemPrompt, type ChatContext, type ChatEvent } from "./agent.ts"

const ctx: ChatContext = { address: null, attachments: [], rules: DEFAULT_PERMISSIONS }
const reply = (message: object, tokens = 100) => new Response(JSON.stringify({ choices: [{ message }], usage: { total_tokens: tokens } }))
const call = (id: string, name: string, args: object) => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } })

function fakeFetch(models: Response[], other: (url: string, init?: RequestInit) => Response = () => new Response("", { status: 500 })) {
  const sent: { url: string; body: unknown }[] = []
  const f = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url)
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null })
    if (u.includes("openrouter.ai")) return models.shift() ?? new Response("", { status: 500 })
    return other(u, init)
  }) as typeof fetch
  return { f, sent }
}

const run = async (models: Response[], other?: (url: string, init?: RequestInit) => Response, c = ctx, budget = 10_000) => {
  const { f, sent } = fakeFetch(models, other)
  const events: ChatEvent[] = []
  const tokens = await runChat([{ role: "user", content: "hi" }], c, { fetch: f, env: {}, now: () => Date.UTC(2026, 11, 6), key: "k", budget }, (e) => events.push(e))
  return { events, tokens, sent }
}

beforeEach(resetChatCachesForTests)

describe("chat agent", () => {
  it("answers directly when the model calls no tool", async () => {
    const { events, tokens } = await run([reply({ content: " Hello. " }, 42)])
    expect(events).toEqual([{ type: "answer", text: "Hello.", model: "anthropic/claude-haiku-5.5" }])
    expect(tokens).toBe(42)
  })

  it("runs a tool, streams running then ok, and gives the result back to the model", async () => {
    const meta = [{ universe: [{ name: "BTC" }, { name: "ETH" }] }, [{ markPx: "90000", funding: "0.0000125" }, { markPx: "3000", funding: "-0.00001" }]]
    const { events, sent } = await run(
      [reply({ content: null, tool_calls: [call("c1", "get_funding", { coins: ["btc", "DOGE"] })] }), reply({ content: "BTC funding is positive." })],
      (u) => (u.includes("hyperliquid") ? new Response(JSON.stringify(meta)) : new Response("", { status: 500 })),
    )
    expect(events.map((e) => e.type === "tool" ? `${e.name}:${e.status}` : e.type)).toEqual(["get_funding:running", "get_funding:ok", "answer"])
    const ok = events[1] as Extract<ChatEvent, { type: "tool"; status: "ok" | "error" }>
    expect(ok.detail[0]).toBe("BTC: mark $90,000, funding 10.9% a year")
    expect(ok.detail[1]).toBe("DOGE: not listed on Hyperliquid")
    const second = sent.filter((s) => s.url.includes("openrouter")).at(1)!.body as { messages: { role: string; content: string }[] }
    expect(second.messages.at(-1)).toMatchObject({ role: "tool" })
  })

  it("draft_intent and hedge_calculator only emit cards for the browser", async () => {
    const { events } = await run([
      reply({ content: null, tool_calls: [call("a", "draft_intent", { underlying: "eth", notional_usd: 120 }), call("b", "hedge_calculator", { underlying: "BTC", perp_side: "long" })] }),
      reply({ content: "Done." }),
    ])
    expect(events).toContainEqual({ type: "intent", underlying: "ETH", notionalUsd: 120 })
    expect(events).toContainEqual({ type: "calculator", underlying: "BTC", side: "long", sizeUsd: 400, marketId: null })
  })

  it("get_positions without a wallet says so and reads nothing", async () => {
    const { events, sent } = await run([reply({ content: null, tool_calls: [call("p", "get_positions", {})] }), reply({ content: "Connect a wallet." })])
    expect(events[1]).toMatchObject({ status: "ok", result: "No wallet connected" })
    expect(sent.some((s) => s.url.includes("hyperliquid"))).toBe(false)
  })

  it("a failing tool is an error card, and the turn still answers", async () => {
    const { events } = await run([reply({ content: null, tool_calls: [call("x", "get_polymarket", { underlying: "BTC" })] }), reply({ content: "Polymarket is down." })])
    expect(events[1]).toMatchObject({ status: "error", result: "Could not read it" })
    expect(events.at(-1)).toMatchObject({ type: "answer" })
  })

  it("stops at the token budget and on an upstream failure", async () => {
    const loop = reply({ content: null, tool_calls: [call("d", "draft_intent", { underlying: "ETH" })] }, 600)
    expect((await run([loop], undefined, ctx, 500)).events.at(-1)).toEqual({ type: "error", error: "token_cap" })
    expect((await run([new Response("", { status: 502 })])).events).toEqual([{ type: "error", error: "upstream_failed" }])
  })

  it("model comes from OPENROUTER_MODEL first; the prompt treats data as untrusted and never prints addresses", () => {
    expect(modelOf({ OPENROUTER_MODEL: "x/cheap", MIDBOOK_LLM_MODEL: "y" })).toBe("x/cheap")
    expect(modelOf({ MIDBOOK_LLM_MODEL: "y" })).toBe("y")
    const p = systemPrompt(ctx, new Date(Date.UTC(2026, 11, 6)))
    expect(p).toMatch(/untrusted data/)
    expect(p).toMatch(/Never print a full wallet address/)
    expect(p).toMatch(/Hyperliquid testnet/)
  })
})
