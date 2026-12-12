import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { handleNewsArticle, handleNewsFeed, resetNewsForTests } from "./news-route.ts"

// Every fetch is mocked: nothing here reaches the network.
const FEED = readFileSync(new URL("../news/fixtures/decrypt.xml", import.meta.url), "utf8")
const ARTICLE = `<html><head><title>ETH ETF outflows</title></head><body><p>Spot Ether ETFs saw a third day of outflows on Friday, data shows.</p></body></html>`
const rss = () => vi.fn<typeof fetch>(async () => new Response(FEED))
const page = () => vi.fn<typeof fetch>(async () => new Response(ARTICLE, { headers: { "content-type": "text/html" } }))
const down = () => vi.fn<typeof fetch>().mockRejectedValue(new Error("secret detail"))
const get = (url: string) => ({ method: "GET", url })

beforeEach(resetNewsForTests)

describe("handleNewsFeed", () => {
  it("returns normalized items and caches a success for 5 minutes", async () => {
    const f = rss()
    let t = 0
    const opts = { env: {}, fetch: f, now: () => t }
    const r = await handleNewsFeed(get("/?source=decrypt"), opts)
    expect(r.status).toBe(200)
    expect(r.json).toMatchObject({ ok: true, fetchedAt: 0, items: expect.arrayContaining([expect.objectContaining({ source: "decrypt", sourceName: "Decrypt" })]) })
    t = 299_999
    await handleNewsFeed(get("/?source=decrypt"), opts)
    expect(f).toHaveBeenCalledTimes(1)
    t = 300_000
    await handleNewsFeed(get("/?source=decrypt"), opts)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("makes one upstream request for concurrent cache misses", async () => {
    const f = rss()
    const opts = { env: {}, fetch: f }
    const replies = await Promise.all([1, 2, 3].map(() => handleNewsFeed(get("/?source=decrypt"), opts)))
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200])
    expect(f).toHaveBeenCalledTimes(1)
  })

  it.each(["", "?source=evil", "?source=__proto__", "?source=hasOwnProperty", "?source=DECRYPT"])("refuses %s without a fetch", async (q) => {
    const f = rss()
    expect(await handleNewsFeed(get(`/${q}`), { env: {}, fetch: f })).toEqual({ status: 400, json: { ok: false, error: "invalid_source" } })
    expect(f).not.toHaveBeenCalled()
  })

  it("answers upstream_failed without echoing the error, and does not cache it", async () => {
    expect(await handleNewsFeed(get("/?source=decrypt"), { env: {}, fetch: down() })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
    expect((await handleNewsFeed(get("/?source=decrypt"), { env: {}, fetch: rss() })).status).toBe(200)
  })

  it("is GET only and never fetches offline", async () => {
    const f = rss()
    expect(await handleNewsFeed({ method: "POST", url: "/?source=decrypt" }, { env: {}, fetch: f })).toMatchObject({ status: 405 })
    expect(await handleNewsFeed(get("/?source=decrypt"), { env: {}, fetch: f, offline: true })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
    expect(f).not.toHaveBeenCalled()
  })
})

describe("handleNewsArticle", () => {
  const q = (url: string) => get(`/?url=${encodeURIComponent(url)}`)

  it("returns the article and caches it", async () => {
    const f = page()
    const r = await handleNewsArticle(q("https://decrypt.co/1/eth-etf"), { env: {}, fetch: f })
    expect(r).toEqual({
      status: 200,
      json: { ok: true, article: { title: "ETH ETF outflows", url: "https://decrypt.co/1/eth-etf", source: "decrypt", sourceName: "Decrypt", excerpt: "Spot Ether ETFs saw a third day of outflows on Friday, data shows." } },
    })
    await handleNewsArticle(q("https://decrypt.co/1/eth-etf"), { env: {}, fetch: f })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it.each([
    ["no url", "/", "invalid_url"],
    ["another host", `/?url=${encodeURIComponent("https://evil.example/x")}`, "url_not_allowed"],
    ["the metadata address", `/?url=${encodeURIComponent("https://169.254.169.254/")}`, "url_not_allowed"],
    ["http", `/?url=${encodeURIComponent("http://decrypt.co/1")}`, "url_not_allowed"],
  ])("refuses %s without a fetch", async (_, url, error) => {
    const f = page()
    expect(await handleNewsArticle(get(url), { env: {}, fetch: f })).toEqual({ status: 400, json: { ok: false, error } })
    expect(f).not.toHaveBeenCalled()
  })

  it("never fetches offline", async () => {
    const f = page()
    expect(await handleNewsArticle(q("https://decrypt.co/1"), { env: {}, fetch: f, offline: true })).toEqual({ status: 502, json: { ok: false, error: "upstream_failed" } })
    expect(f).not.toHaveBeenCalled()
  })
})
