import type { IncomingMessage, ServerResponse } from "node:http"
import { Readable } from "node:stream"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { handleEns, handleEnsHttp, handleQuote, handleQuoteHttp, resetEthReadForTests } from "./eth-read-route.ts"

// Every RPC is a mocked fetch: nothing here reaches the network.
const word = (n: bigint) => "0x" + n.toString(16).padStart(64, "0")
const rpc = (body: object = { result: word(4_676_173_701n) }) =>
  vi.fn(async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }))) as unknown as typeof fetch & ReturnType<typeof vi.fn>
const reverted = () => rpc({ error: { code: 3, message: "execution reverted" } })
const down = () => vi.fn().mockRejectedValue(new Error("secret detail")) as unknown as typeof fetch & ReturnType<typeof vi.fn>
const get = (url: string) => ({ method: "GET", url })
const ADDR = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"

beforeEach(resetEthReadForTests)

describe("handleQuote", () => {
  it("quotes through the mocked RPC and caches a success for 15 s", async () => {
    const f = rpc()
    let t = 0
    const opts = { env: {}, fetch: f, now: () => t }
    const r = await handleQuote(get("/?underlying=ETH&amount=3"), opts)
    expect(r).toMatchObject({ status: 200, json: { ok: true, quote: { amountOutUsdc: "4676.173701", pool: "WETH/USDC 0.05%" } } })
    t = 14_999
    expect((await handleQuote(get("/?underlying=ETH&amount=3"), opts)).json).toEqual(r.json)
    expect(f).toHaveBeenCalledTimes(1)
    t = 15_000
    await handleQuote(get("/?underlying=ETH&amount=3"), opts)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("uses MIDBOOK_ETH_RPC_URL when set", async () => {
    const f = rpc()
    await handleQuote(get("/?underlying=ETH&amount=1"), { env: { MIDBOOK_ETH_RPC_URL: "https://rpc.test" }, fetch: f })
    expect(f.mock.calls[0][0]).toBe("https://rpc.test")
  })

  it.each([
    ["an unknown underlying", "/?underlying=BTC&amount=1", 404, "no_pool"],
    ["a prototype key", "/?underlying=__proto__&amount=1", 404, "no_pool"],
    ["a bad amount", "/?underlying=ETH&amount=1e3", 400, "invalid_amount"],
    ["no amount", "/?underlying=ETH", 400, "invalid_amount"],
  ])("refuses %s without an RPC call", async (_, url, status, error) => {
    const f = rpc()
    expect(await handleQuote(get(url), { env: {}, fetch: f })).toEqual({ status, json: { ok: false, error } })
    expect(f).not.toHaveBeenCalled()
  })

  it("answers rpc_failed without echoing the error, and does not cache it", async () => {
    expect(await handleQuote(get("/?underlying=ETH&amount=3"), { env: {}, fetch: down() })).toEqual({ status: 502, json: { ok: false, error: "rpc_failed" } })
    expect((await handleQuote(get("/?underlying=ETH&amount=3"), { env: {}, fetch: rpc() })).status).toBe(200)
  })

  it("is GET only and never calls the RPC offline", async () => {
    const f = rpc()
    expect(await handleQuote({ method: "POST", url: "/" }, { env: {}, fetch: f })).toMatchObject({ status: 405 })
    expect(await handleQuote(get("/?underlying=ETH&amount=3"), { env: {}, fetch: f, offline: true })).toEqual({ status: 502, json: { ok: false, error: "rpc_failed" } })
    expect(f).not.toHaveBeenCalled()
  })
})

describe("handleEns ?name=", () => {
  it("answers address null for a name with no address, and refuses a malformed name without a call", async () => {
    const f = reverted()
    expect(await handleEns(get("/?name=Nobody.ETH"), { env: {}, fetch: f })).toEqual({ status: 200, json: { ok: true, name: "nobody.eth", address: null } })
    const g = reverted()
    expect(await handleEns(get("/?name=x"), { env: {}, fetch: g })).toEqual({ status: 200, json: { ok: true, name: "x", address: null } })
    expect(g).not.toHaveBeenCalled()
  })

  it("says rpc_failed when the RPC is down", async () => {
    expect(await handleEns(get("/?name=vitalik.eth"), { env: {}, fetch: down() })).toEqual({ status: 502, json: { ok: false, error: "rpc_failed" } })
  })
})

describe("handleEns", () => {
  it("answers name null when there is no primary name, and caches it by lowercased address", async () => {
    const f = reverted()
    expect(await handleEns(get(`/?address=${ADDR}`), { env: {}, fetch: f })).toEqual({ status: 200, json: { ok: true, name: null, avatar: null } })
    expect((await handleEns(get(`/?address=${ADDR.toLowerCase()}`), { env: {}, fetch: f })).status).toBe(200)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it.each([["no address", "/"], ["a short address", "/?address=0x1234"], ["a name", "/?address=vitalik.eth"]])(
    "refuses %s without an RPC call",
    async (_, url) => {
      const f = rpc()
      expect(await handleEns(get(url), { env: {}, fetch: f })).toEqual({ status: 400, json: { ok: false, error: "invalid_address" } })
      expect(f).not.toHaveBeenCalled()
    },
  )

  it("answers rpc_failed on a transport failure, without caching it", async () => {
    expect(await handleEns(get(`/?address=${ADDR}`), { env: {}, fetch: down() })).toEqual({ status: 502, json: { ok: false, error: "rpc_failed" } })
    expect((await handleEns(get(`/?address=${ADDR}`), { env: {}, fetch: reverted() })).status).toBe(200)
  })

  it("answers the agent query without an RPC call when MIDBOOK_AGENT_ENS is unset", async () => {
    const f = rpc()
    expect(await handleEns(get("/?agent=1"), { env: {}, fetch: f })).toEqual({ status: 200, json: { ok: true, name: null, avatar: null } })
    expect(f).not.toHaveBeenCalled()
  })

  it("is GET only and never calls the RPC offline", async () => {
    const f = rpc()
    expect(await handleEns({ method: "POST", url: "/" }, { env: {}, fetch: f })).toMatchObject({ status: 405 })
    expect(await handleEns(get(`/?address=${ADDR}`), { env: {}, fetch: f, offline: true })).toMatchObject({ status: 502 })
    expect(f).not.toHaveBeenCalled()
  })
})

// The guard in front of both routes, as the dev plugins and the prod server mount it.
describe.each([
  ["/api/quote", handleQuoteHttp, "/?underlying=ETH&amount=3", "MIDBOOK_QUOTE_RATE_LIMIT", 30],
  ["/api/ens", handleEnsHttp, `/?address=${ADDR}`, "MIDBOOK_ENS_RATE_LIMIT", 60],
] as const)("%s guard", (_, handle, url, limitName, defaultLimit) => {
  async function call(headers: Record<string, string>, env: Record<string, string> = {}, f = rpc()) {
    const req = Object.assign(Readable.from([]), { method: "GET", url, headers, socket: { remoteAddress: "10.0.0.1" } }) as unknown as IncomingMessage
    const out = { status: 0, headers: {} as Record<string, string>, body: "" }
    const res = {
      setHeader: (k: string, v: string) => void (out.headers[k.toLowerCase()] = v),
      end: (b: string) => void (out.body = b),
      set statusCode(c: number) {
        out.status = c
      },
    } as unknown as ServerResponse
    // Offline: a request past the guard answers 502 without any RPC call.
    await handle(req, res, { env, fetch: f, offline: true, now: () => 1000 })
    return { ...out, json: JSON.parse(out.body) }
  }
  const host = "localhost:5173"
  const sameOrigin = { host, "sec-fetch-site": "same-origin" }

  it("403s a foreign origin or no origin signal, without an RPC call", async () => {
    const f = rpc()
    expect(await call({ host, origin: "http://evil.example" }, {}, f)).toMatchObject({ status: 403, json: { ok: false, error: "forbidden" } })
    expect((await call({ host, "sec-fetch-site": "cross-site", origin: "http://evil.example" }, {}, f)).status).toBe(403)
    expect((await call({ host }, {}, f)).status).toBe(403)
    expect((await call({ host, origin: "https://midbook.example" }, { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://other.example" }, f)).status).toBe(403)
    expect(f).not.toHaveBeenCalled()
  })

  it("allows a same-origin browser GET and an allowlisted Origin", async () => {
    expect((await call(sameOrigin)).status).toBe(502)
    expect((await call({ host, origin: "http://localhost:5173" })).status).toBe(502)
    expect((await call({ host, origin: "https://midbook.example" }, { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://midbook.example" })).status).toBe(502)
  })

  it(`429s with Retry-After over ${defaultLimit} per window, and ${limitName} overrides`, async () => {
    for (let i = 0; i < defaultLimit; i++) expect((await call(sameOrigin)).status).toBe(502)
    const r = await call(sameOrigin)
    expect(r).toMatchObject({ status: 429, json: { ok: false, error: "rate_limited" } })
    expect(r.headers["retry-after"]).toBe("60")
    resetEthReadForTests()
    const env = { [limitName]: "1" }
    expect((await call(sameOrigin, env)).status).toBe(502)
    expect((await call(sameOrigin, env)).status).toBe(429)
  })
})

it("keeps a separate counter per route", async () => {
  const req = (url: string) =>
    Object.assign(Readable.from([]), { method: "GET", url, headers: { "sec-fetch-site": "same-origin" }, socket: { remoteAddress: "10.0.0.2" } }) as unknown as IncomingMessage
  const status = async (handle: typeof handleQuoteHttp, url: string) => {
    let s = 0
    const res = { setHeader() {}, end() {}, set statusCode(c: number) { s = c } } as unknown as ServerResponse
    await handle(req(url), res, { env: { MIDBOOK_QUOTE_RATE_LIMIT: "1", MIDBOOK_ENS_RATE_LIMIT: "1" }, fetch: rpc(), offline: true })
    return s
  }
  expect(await status(handleQuoteHttp, "/?underlying=ETH&amount=3")).toBe(502)
  expect(await status(handleQuoteHttp, "/?underlying=ETH&amount=3")).toBe(429)
  expect(await status(handleEnsHttp, `/?address=${ADDR}`)).toBe(502)
})
