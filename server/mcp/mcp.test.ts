import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { Readable } from "node:stream"
import { beforeEach, describe, expect, it } from "vitest"
import { NO_SETTLEMENT, PAYMENT_REQUIRED_HEADER, paymentRequired, paymentRequiredHeader, X402_VERSION } from "./challenge.ts"
import { handleMcpHttp, handleX402Http, resetMcpRateLimitForTests } from "./http.ts"
import { handleMcpRequest } from "./rpc.ts"
import { encodeFrame, readFrames, serveStdio } from "./stdio.ts"
import { callTool, summarise, TOOLS, viewGroup } from "./tools.ts"
import { DATA_SOURCE_LABEL, DEMO_PORTFOLIO } from "../../src/lib/demo.ts"
import { groupLegs } from "../../src/lib/hedge.ts"

const demoGroups = groupLegs(DEMO_PORTFOLIO.positions, DEMO_PORTFOLIO.balances, DEMO_PORTFOLIO.markets)

describe("x402 challenge", () => {
  it("is version 2, has an empty accepts list, and never names a payee", () => {
    const body = paymentRequired("http://127.0.0.1/api/x402/summary")
    expect(body.x402Version).toBe(X402_VERSION)
    expect(body.accepts).toEqual([])
    expect(body.error).toBe(NO_SETTLEMENT)
    expect(JSON.stringify(body)).not.toMatch(/payTo|"accepts":\[\{/)
    const decoded = JSON.parse(Buffer.from(paymentRequiredHeader(body), "base64").toString("utf8"))
    expect(decoded).toEqual(body)
  })
})

describe("group_summary and explain_group", () => {
  it("returns labelled demo groups with the known ETH drift, and never calls the network", async () => {
    const fetchPortfolio = async () => {
      throw new Error("network")
    }
    const r = await callTool("group_summary", { demo: true }, { fetchPortfolio })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const data = r.data as { source: string; sourceLabel: string; address: null; groups: { underlying: string; driftPct: number | null }[] }
    expect(data.source).toBe("demo")
    expect(data.sourceLabel).toBe(DATA_SOURCE_LABEL.demo)
    expect(data.address).toBeNull()
    const eth = data.groups.find((g) => g.underlying === "ETH")
    const live = viewGroup(demoGroups.find((g) => g.underlying === "ETH")!)
    expect(eth).toEqual(live)
    expect(eth?.driftPct).toBe(30)
  })

  it("rejects a missing or invalid address without fetching", async () => {
    const fetchPortfolio = async () => {
      throw new Error("network")
    }
    for (const args of [{}, { address: "0x123" }, { address: 1 }]) {
      expect(await callTool("group_summary", args as Record<string, unknown>, { fetchPortfolio })).toEqual({
        ok: false,
        error: "Provide demo: true, or address as a 42-character 0x Hyperliquid address.",
      })
    }
  })

  it("maps a failed live fetch to a fixed error", async () => {
    const r = await callTool("group_summary", { address: "0x" + "ab".repeat(20) }, { fetchPortfolio: async () => Promise.reject(new Error("down")) })
    expect(r).toEqual({ ok: false, error: "Couldn't read Hyperliquid, nothing changed." })
  })

  it("rounds group_summary drift to 2 decimals", () => {
    const sol = demoGroups.find((g) => g.underlying === "SOL")!
    expect(String(sol.drift).length).toBeGreaterThan(6)
    expect(viewGroup(sol).driftPct).toBe(2.91)
    expect(viewGroup({ ...sol, drift: null }).driftPct).toBeNull()
  })

  it("explains the demo ETH group with the template, citing the 30% drift", async () => {
    const r = await callTool("explain_group", { demo: true, underlying: "ETH" })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const data = r.data as { source: string; explanation: { whatsOff: string }; drift: string }
    expect(data.source).toBe("demo")
    expect(data.drift).toBe("+30.00%")
    expect(data.explanation.whatsOff).toMatch(/30/)
  })

  it("says when a group is missing", async () => {
    expect(await callTool("explain_group", { demo: true, underlying: "DOGE" })).toEqual({ ok: false, error: "No group named DOGE." })
  })

  it("matches summarise() to viewGroup of every demo leg", () => {
    const s = summarise(DEMO_PORTFOLIO, "demo", null)
    expect(s.groups.map((g) => g.underlying).sort()).toEqual(demoGroups.map((g) => g.underlying).sort())
  })
})

describe("MCP JSON-RPC", () => {
  it("lists the two read-only tools", async () => {
    const res = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "tools/list" })
    expect(res).toEqual({ jsonrpc: "2.0", id: 1, result: { tools: TOOLS } })
    expect(TOOLS.map((t) => t.name)).toEqual(["group_summary", "explain_group"])
  })

  it("initialize advertises Midbook, or Midbook (ens) when MIDBOOK_AGENT_ENS is set", async () => {
    const plain = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize" })
    expect(plain?.result).toMatchObject({ protocolVersion: "2024-11-05", serverInfo: { name: "Midbook" }, capabilities: { tools: {} } })
    const named = await handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "initialize" }, { env: { MIDBOOK_AGENT_ENS: " midbook.eth " } })
    const namedResult = named?.result as { serverInfo: { name: string } } | undefined
    expect(namedResult?.serverInfo.name).toBe("Midbook (midbook.eth)")
  })

  it("calls group_summary and returns JSON text content", async () => {
    const res = await handleMcpRequest({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "group_summary", arguments: { demo: true } } })
    const result = res?.result as { content: { type: string; text: string }[]; isError: boolean } | undefined
    expect(result?.isError).toBe(false)
    const data = JSON.parse(result?.content[0].text ?? "{}") as { groups: { underlying: string }[] }
    expect(data.groups.some((g) => g.underlying === "ETH")).toBe(true)
  })

  it("returns isError for a bad tool call, and method not found for anything else", async () => {
    const bad = await handleMcpRequest({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "execute" } })
    const badResult = bad?.result as { isError: boolean } | undefined
    expect(badResult?.isError).toBe(true)
    const miss = await handleMcpRequest({ jsonrpc: "2.0", id: 5, method: "resources/list" })
    expect(miss?.error?.code).toBe(-32601)
  })

  it("answers an invalid request with -32600 even without an id, and never echoes a bad id", async () => {
    const invalid = (id: unknown) => ({ jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid request." } })
    expect(await handleMcpRequest([{ jsonrpc: "2.0", id: 1, method: "tools/list" }])).toEqual(invalid(null))
    expect(await handleMcpRequest({ jsonrpc: "1.0", method: "tools/list" })).toEqual(invalid(null))
    expect(await handleMcpRequest({ jsonrpc: "2.0", id: { x: 1 }, method: "tools/list" })).toEqual(invalid(null))
    expect(await handleMcpRequest({ jsonrpc: "2.0", id: 7, method: "tools/call", params: ["group_summary"] })).toEqual(invalid(7))
    expect(await handleMcpRequest(null)).toEqual(invalid(null))
  })

  it("ignores initialized notifications", async () => {
    expect(await handleMcpRequest({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull()
  })
})

describe("stdio framing", () => {
  it("round-trips a framed tools/list request", async () => {
    const req = { jsonrpc: "2.0", id: 1, method: "tools/list" }
    const chunks: Buffer[] = []
    await serveStdio(Readable.from([encodeFrame(req)]), { write: (b) => chunks.push(b) })
    const frames = []
    for await (const m of readFrames(Readable.from([Buffer.concat(chunks)]))) frames.push(m)
    expect(frames).toHaveLength(1)
    expect(frames[0]).toEqual({ jsonrpc: "2.0", id: 1, result: { tools: TOOLS } })
  })
})

describe("HTTP routes", () => {
  beforeEach(() => resetMcpRateLimitForTests())
  const start = async (env: Record<string, string | undefined> = {}) => {
    const server: Server = createServer((req, res) => {
      const path = (req.url ?? "").split("?")[0]
      if (path === "/api/x402/summary") return handleX402Http(req, res)
      if (path === "/api/mcp") return void handleMcpHttp(req, res, { env })
      res.statusCode = 404
      res.end()
    })
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r))
    const port = (server.address() as AddressInfo).port
    const url = (p: string) => `http://127.0.0.1:${port}${p}`
    return { server, url, stop: () => new Promise<void>((r, j) => server.close((e) => (e ? j(e) : r()))) }
  }

  it("GET /api/x402/summary is 402 with a decodable PAYMENT-REQUIRED header, even with PAYMENT-SIGNATURE set", async () => {
    const { url, stop } = await start()
    try {
      const res = await fetch(url("/api/x402/summary"), { headers: { "PAYMENT-SIGNATURE": "not-a-payment" } })
      expect(res.status).toBe(402)
      const body = (await res.json()) as { accepts: unknown[]; error: string }
      expect(body.accepts).toEqual([])
      expect(body.error).toBe(NO_SETTLEMENT)
      const header = res.headers.get(PAYMENT_REQUIRED_HEADER)
      expect(header).toBeTruthy()
      expect(JSON.parse(Buffer.from(header!, "base64").toString("utf8"))).toEqual(body)
    } finally {
      await stop()
    }
  })

  it("POST /api/mcp lists tools and can call group_summary", async () => {
    const { url, stop } = await start()
    try {
      const list = await fetch(url("/api/mcp"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
      expect(list.status).toBe(200)
      const listed = (await list.json()) as { result: { tools: { name: string }[] } }
      expect(listed.result.tools.map((t) => t.name)).toEqual(["group_summary", "explain_group"])
      const call = await fetch(url("/api/mcp"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "group_summary", arguments: { demo: true } } }),
      })
      const body = (await call.json()) as { result: { content: { text: string }[]; isError: boolean } }
      expect(body.result.isError).toBe(false)
      expect(JSON.parse(body.result.content[0].text).groups.some((g: { underlying: string }) => g.underlying === "SOL")).toBe(true)
    } finally {
      await stop()
    }
  })

  it("POST /api/mcp refuses a batch with an Invalid Request error, not a silent 204", async () => {
    const { url, stop } = await start()
    try {
      const res = await fetch(url("/api/mcp"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "tools/list" }]) })
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request." } })
    } finally {
      await stop()
    }
  })

  const listTools = (url: (p: string) => string, headers: Record<string, string> = {}) =>
    fetch(url("/api/mcp"), {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })

  it("POST /api/mcp answers 429 with Retry-After once one IP is over the limit", async () => {
    const { url, stop } = await start({ MIDBOOK_EXPLAIN_RATE_LIMIT: "2" })
    try {
      expect((await listTools(url)).status).toBe(200)
      expect((await listTools(url)).status).toBe(200)
      const limited = await listTools(url)
      expect(limited.status).toBe(429)
      expect(limited.headers.get("retry-after")).toMatch(/^\d+$/)
      expect(await limited.json()).toEqual({ error: "Rate limit exceeded." })
    } finally {
      await stop()
    }
  })

  it("POST /api/mcp ignores X-Forwarded-For unless MIDBOOK_TRUST_PROXY=1, then keys on the rightmost hop", async () => {
    const direct = await start({ MIDBOOK_EXPLAIN_RATE_LIMIT: "1" })
    try {
      expect((await listTools(direct.url, { "x-forwarded-for": "10.0.0.1" })).status).toBe(200)
      // A spoofed header does not buy a fresh bucket without the proxy setting.
      expect((await listTools(direct.url, { "x-forwarded-for": "10.0.0.2" })).status).toBe(429)
    } finally {
      await direct.stop()
    }
    resetMcpRateLimitForTests()
    const proxied = await start({ MIDBOOK_EXPLAIN_RATE_LIMIT: "1", MIDBOOK_TRUST_PROXY: "1" })
    try {
      expect((await listTools(proxied.url, { "x-forwarded-for": "1.1.1.1, 10.0.0.1" })).status).toBe(200)
      expect((await listTools(proxied.url, { "x-forwarded-for": "2.2.2.2, 10.0.0.1" })).status).toBe(429)
      expect((await listTools(proxied.url, { "x-forwarded-for": "1.1.1.1, 10.0.0.2" })).status).toBe(200)
    } finally {
      await proxied.stop()
    }
  })
})
