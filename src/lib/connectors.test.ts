import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchConnectors, hasTest, runConnectorTest } from "./connectors"

// Every call is a fake fetch: nothing here reaches the network.
const reply = (status: number, json: unknown) => vi.fn(async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch
const signal = () => new AbortController().signal

afterEach(() => vi.unstubAllGlobals())

const hl = { id: "hyperliquid", name: "Hyperliquid", summary: "s", note: "n", status: "live", capabilities: [{ kind: "read", label: "Read", status: "live" }] }

describe("fetchConnectors", () => {
  it("returns a well-formed list", async () => {
    expect(await fetchConnectors(reply(200, { connectors: [hl], offline: false }))).toEqual({ connectors: [hl], offline: false })
  })
  it("rejects an unknown status instead of guessing", async () => {
    await expect(fetchConnectors(reply(200, { connectors: [{ ...hl, status: "green" }] }))).rejects.toThrow("unreadable")
  })
  it("rejects an HTTP error", async () => {
    await expect(fetchConnectors(reply(500, {}))).rejects.toThrow("HTTP 500")
  })
})

describe("runConnectorTest", () => {
  it("Hyperliquid: reads the ETH mid from allMids", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ETH: "3412.5", BTC: "1" })))
    vi.stubGlobal("fetch", f)
    expect(await runConnectorTest("hyperliquid", fetch, signal())).toEqual({ ok: true, text: "ETH mid $3,412.50" })
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ type: "allMids" })
  })
  it("Hyperliquid: a missing mid is an honest failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({}))))
    expect(await runConnectorTest("hyperliquid", fetch, signal())).toEqual({ ok: false, text: "Hyperliquid returned no ETH mid" })
  })
  it("Polymarket: names the top market by 24h volume, or fails honestly", async () => {
    const m = (id: string, question: string, yes: number, volume24h: number) => ({
      id,
      question,
      slug: `m-${id}`,
      url: `https://polymarket.com/event/m-${id}`,
      outcomes: [
        { name: "Yes", price: yes },
        { name: "No", price: 1 - yes },
      ],
      volume24h,
      endDate: null,
      underlying: "ETH",
    })
    const markets = [m("1", "Will ETH dip to $2,000?", 0.1, 10), m("2", "Will ETH be above $4,000 on Dec 31?", 0.22, 99)]
    const ok = reply(200, { ok: true, markets, fetchedAt: 1 })
    expect(await runConnectorTest("polymarket", ok, signal())).toEqual({ ok: true, text: "Top: 'Will ETH be above $4,000 on Dec 31?' 22% YES" })
    expect(await runConnectorTest("polymarket", reply(502, { ok: false, error: "upstream_failed" }), signal())).toEqual({
      ok: false,
      text: "Trends read failed: Polymarket's public API did not answer",
    })
    expect((await runConnectorTest("polymarket", reply(200, { ok: true, markets: [], fetchedAt: 1 }), signal())).ok).toBe(false)
  })
  it("Uniswap: quote ok and RPC failure", async () => {
    const quote = { underlying: "ETH", amountIn: "1", amountOutUsdc: "3400", usdcPerUnit: 3400, source: "Uniswap v3 QuoterV2", chain: "Ethereum", pool: "WETH/USDC 0.05%", quotedAt: "2026-12-05T00:00:00Z" }
    expect(await runConnectorTest("uniswap", reply(200, { ok: true, quote }))).toEqual({ ok: true, text: "1 ETH ≈ $3,400.00 on WETH/USDC 0.05%" })
    expect((await runConnectorTest("uniswap", reply(502, { ok: false, error: "rpc_failed" }))).ok).toBe(false)
  })
  it("ENS: resolves the test address, or says nothing came back", async () => {
    expect(await runConnectorTest("ens", reply(200, { ok: true, name: "vitalik.eth", avatar: null }))).toEqual({ ok: true, text: "0xd8dA…6045 → vitalik.eth" })
    expect((await runConnectorTest("ens", reply(502, { ok: false, error: "rpc_failed" }))).ok).toBe(false)
  })
  it("Hedera: latest sequence number, not configured, and a mirror error", async () => {
    const ev = (n: number) => ({ sequenceNumber: n, consensusTimestamp: null, envelope: {} })
    expect(await runConnectorTest("hedera", reply(200, { configured: true, network: "testnet", topicId: "0.0.1", events: [ev(3), ev(9)] }))).toEqual({ ok: true, text: "Topic 0.0.1, latest seq 9" })
    expect(await runConnectorTest("hedera", reply(200, { configured: false, network: "testnet", topicId: null, events: [] }))).toEqual({ ok: false, text: "No audit topic on this server" })
    expect(await runConnectorTest("hedera", reply(502, { ok: false, error: "mirror_unavailable" }))).toEqual({ ok: false, text: "Audit read failed (mirror_unavailable)" })
  })
  it("MCP: lists tool names", async () => {
    const f = reply(200, { jsonrpc: "2.0", id: 1, result: { tools: [{ name: "group_summary" }, { name: "explain_group" }] } })
    expect(await runConnectorTest("mcp", f)).toEqual({ ok: true, text: "Tools: group_summary, explain_group" })
    expect((await runConnectorTest("mcp", reply(429, {}))).ok).toBe(false)
  })
  it("x402: a 402 is the expected answer, anything else fails", async () => {
    expect((await runConnectorTest("x402", reply(402, {}))).ok).toBe(true)
    expect(await runConnectorTest("x402", reply(200, {}))).toEqual({ ok: false, text: "Expected 402, got HTTP 200" })
  })
  it("News: shows the latest CoinDesk headline, and a failed feed honestly", async () => {
    const item = { title: "ETH ETF outflows", url: "https://www.coindesk.com/a", publishedAt: null, source: "coindesk", sourceName: "CoinDesk", summary: "" }
    const f = reply(200, { ok: true, fetchedAt: 1, items: [item] })
    expect(await runConnectorTest("news", f)).toEqual({ ok: true, text: "CoinDesk: ETH ETF outflows" })
    expect((f as unknown as { mock: { calls: [string][] } }).mock.calls[0][0]).toBe("/api/news/feed?source=coindesk")
    expect(await runConnectorTest("news", reply(502, { ok: false, error: "upstream_failed" }))).toEqual({
      ok: false,
      text: "The outlet did not answer. Try again in a moment.",
    })
    expect(await runConnectorTest("news", reply(200, { ok: true, items: [] }))).toEqual({ ok: false, text: "The CoinDesk feed has no stories" })
  })
  it("a thrown fetch becomes a failed result", async () => {
    const f = vi.fn().mockRejectedValue(new Error("network down")) as unknown as typeof fetch
    expect(await runConnectorTest("hedera", f)).toEqual({ ok: false, text: "network down" })
  })
  it("Telegram and the LLM have no live test (config status only)", () => {
    expect(hasTest("telegram")).toBe(false)
    expect(hasTest("openrouter")).toBe(false)
    expect(hasTest("mcp")).toBe(true)
  })
})
