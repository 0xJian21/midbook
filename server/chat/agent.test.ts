import { beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_PERMISSIONS } from "../../src/lib/permissions.ts"
import { HL_CACHE_MS, hlInfo, modelOf, resetChatCachesForTests, runChat, systemPrompt, type ChatContext, type ChatEvent } from "./agent.ts"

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

const fundingCall = (id: string, coins = ["BTC"]) => reply({ content: null, tool_calls: [call(id, "get_funding", { coins })] })

describe("tool errors", () => {
  it("send a fixed code, never the upstream text", async () => {
    const secret = "SECRET-FRAGMENT-xyz"
    const { events } = await run([fundingCall("e"), reply({ content: "ok" })], () => new Response(`{"bad": ${secret}`))
    expect(events[1]).toMatchObject({ status: "error", detail: ["upstream_error"] })
    expect(JSON.stringify(events)).not.toContain(secret)
  })

  it("the model gets the same code", async () => {
    const { sent } = await run([fundingCall("e"), reply({ content: "ok" })], () => new Response("nope SECRET", { status: 500 }))
    const second = sent.filter((s) => s.url.includes("openrouter")).at(1)!.body as { messages: { role: string; content: string }[] }
    expect(second.messages.at(-1)!.content).toBe(JSON.stringify({ error: "upstream_error" }))
  })

  it("a timeout is upstream_timeout", async () => {
    const { events } = await run([fundingCall("t"), reply({ content: "ok" })], () => {
      throw new DOMException("t", "TimeoutError")
    })
    expect(events[1]).toMatchObject({ status: "error", detail: ["upstream_timeout"] })
  })
})

describe("upstream body cap", () => {
  it("an oversize Hyperliquid body is body_too_large", async () => {
    const { events } = await run([fundingCall("b"), reply({ content: "ok" })], () => new Response("x".repeat(2_000_001)))
    expect(events[1]).toMatchObject({ status: "error", detail: ["body_too_large"] })
  })

  it("an oversize model reply is an upstream failure", async () => {
    const { events } = await run([new Response("x".repeat(2_000_001))])
    expect(events).toEqual([{ type: "error", error: "upstream_failed" }])
  })
})

describe("client disconnect", () => {
  it("aborts the upstream fetch signal, stops the loop and emits nothing more", async () => {
    const ac = new AbortController()
    const signals: AbortSignal[] = []
    let modelCalls = 0
    const f = (async (_url: string | URL, init?: RequestInit) => {
      signals.push(init!.signal as AbortSignal)
      modelCalls++
      ac.abort()
      if (init!.signal!.aborted) throw new DOMException("aborted", "AbortError")
      return reply({ content: "late" })
    }) as typeof fetch
    const events: ChatEvent[] = []
    await runChat([{ role: "user", content: "hi" }], ctx, { fetch: f, env: {}, now: () => 0, key: "k", budget: 10_000, signal: ac.signal }, (e) => events.push(e))
    expect(signals[0].aborted).toBe(true)
    expect(modelCalls).toBe(1)
    expect(events).toEqual([])
  })

  it("does not start another round after a tool when aborted", async () => {
    const ac = new AbortController()
    const events: ChatEvent[] = []
    let modelCalls = 0
    const f = (async (url: string | URL) => {
      if (String(url).includes("openrouter")) {
        modelCalls++
        return reply({ content: null, tool_calls: [call("d", "draft_intent", { underlying: "ETH" })] })
      }
      return new Response("", { status: 500 })
    }) as typeof fetch
    await runChat([{ role: "user", content: "hi" }], ctx, { fetch: f, env: {}, now: () => 0, key: "k", budget: 10_000, signal: ac.signal }, (e) => {
      events.push(e)
      if (e.type === "tool" && e.status === "running") ac.abort()
    })
    expect(modelCalls).toBe(1)
    expect(events.some((e) => e.type === "answer" || e.type === "error")).toBe(false)
  })
})

describe("Hyperliquid info cache", () => {
  const harness = (respond: () => Response = () => new Response(JSON.stringify({ ok: 1 }))) => {
    let t = 1_000
    const f = vi.fn(async () => respond()) as unknown as typeof fetch
    const read = (body: object) => hlInfo<{ ok: number }>(body, { fetch: f, env: {}, now: () => t })
    return { read, f, advance: (ms: number) => (t += ms) }
  }

  it("concurrent identical reads call fetch once", async () => {
    const h = harness()
    await Promise.all([h.read({ type: "allMids" }), h.read({ type: "allMids" }), h.read({ type: "allMids" })])
    expect(h.f).toHaveBeenCalledTimes(1)
  })

  it("one caller aborting does not cancel the shared read for another", async () => {
    let t = 1_000
    const seen: (AbortSignal | undefined)[] = []
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => {
      seen.push(init?.signal ?? undefined)
      await gate
      return new Response(JSON.stringify({ ok: 1 }))
    }) as unknown as typeof fetch
    const ac = new AbortController()
    const first = hlInfo<{ ok: number }>({ type: "allMids" }, { fetch: f, env: {}, now: () => t, signal: ac.signal })
    const second = hlInfo<{ ok: number }>({ type: "allMids" }, { fetch: f, env: {}, now: () => t })
    const firstResult = expect(first).rejects.toThrow()
    ac.abort()
    await firstResult
    release()
    await expect(second).resolves.toEqual({ ok: 1 })
    expect(f).toHaveBeenCalledTimes(1)
    expect(seen[0]).toBeDefined()
    expect(seen[0]!.aborted).toBe(false)
  })

  it("repeat reads within the TTL hit the cache; after it, fetch again", async () => {
    const h = harness()
    await h.read({ type: "allMids" })
    h.advance(HL_CACHE_MS - 1)
    await h.read({ type: "allMids" })
    expect(h.f).toHaveBeenCalledTimes(1)
    h.advance(1)
    await h.read({ type: "allMids" })
    expect(h.f).toHaveBeenCalledTimes(2)
  })

  it("different bodies are separate keys", async () => {
    const h = harness()
    await h.read({ type: "clearinghouseState", user: "0x1" })
    await h.read({ type: "clearinghouseState", user: "0x2" })
    await h.read({ type: "spotClearinghouseState", user: "0x1" })
    expect(h.f).toHaveBeenCalledTimes(3)
  })

  it("errors are not cached", async () => {
    let n = 0
    const h = harness(() => (n++ === 0 ? new Response("", { status: 500 }) : new Response(JSON.stringify({ ok: 1 }))))
    await expect(h.read({ type: "meta" })).rejects.toThrow()
    await expect(h.read({ type: "meta" })).resolves.toEqual({ ok: 1 })
    expect(h.f).toHaveBeenCalledTimes(2)
  })
})
