import { describe, expect, it } from "vitest"
import { fetchArticle, fetchFeed, NewsFetchError, NOT_ALLOWED_TEXT, newsSourceOfUrl, sameArticle, sourceForUrl } from "./news.ts"
import type { NewsItem } from "./types.ts"

const item: NewsItem = {
  title: "ETH ETF outflows hit $400M",
  url: "https://www.coindesk.com/markets/2026/12/05/eth-etf-outflows",
  publishedAt: "2026-12-05T08:00:00.000Z",
  source: "coindesk",
  sourceName: "CoinDesk",
  summary: "Spot ether funds saw outflows.",
  image: null,
}

type Call = { url: string; init?: RequestInit }
function fakeFetch(replies: Record<string, { status: number; body: unknown }>) {
  const calls: Call[] = []
  const doFetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const path = url.split("?")[0]
    const r = replies[path]
    if (!r) throw new Error(`unexpected ${url}`)
    return new Response(typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status })
  }) as typeof fetch
  return { doFetch, calls }
}

describe("newsSourceOfUrl", () => {
  it("accepts https links on the four outlets, with or without www", () => {
    expect(newsSourceOfUrl("https://www.coindesk.com/x")).toBe("coindesk")
    expect(newsSourceOfUrl("https://theblock.co/post/1")).toBe("theblock")
    expect(newsSourceOfUrl("  https://decrypt.co/1/a  ")).toBe("decrypt")
    expect(newsSourceOfUrl("https://COINTELEGRAPH.com/news/a")).toBe("cointelegraph")
  })
  it("rejects other hosts, http, ports, credentials, look-alikes and junk", () => {
    for (const bad of [
      "https://example.com/a",
      "http://www.coindesk.com/a",
      "https://www.coindesk.com:8443/a",
      "https://user:pw@decrypt.co/a",
      "https://coindesk.com.evil.io/a",
      "https://evilcoindesk.com/a",
      "javascript:alert(1)",
      "coindesk.com/a",
      "",
      `https://decrypt.co/${"a".repeat(2001)}`,
    ]) {
      expect(newsSourceOfUrl(bad), bad).toBeNull()
    }
  })
})

describe("sameArticle", () => {
  it("ignores tracking parameters, fragment, www and a trailing slash", () => {
    expect(sameArticle("https://www.coindesk.com/a/b/?utm_source=x#top", "https://coindesk.com/a/b")).toBe(true)
    expect(sameArticle("https://decrypt.co/a", "https://decrypt.co/b")).toBe(false)
  })
})

describe("fetchFeed", () => {
  it("returns well-formed items and drops malformed or off-allowlist ones", async () => {
    const { doFetch, calls } = fakeFetch({
      "/api/news/feed": {
        status: 200,
        body: { ok: true, fetchedAt: 1, items: [item, { ...item, url: "https://evil.example/a" }, { ...item, title: "" }, { title: "x" }, null] },
      },
    })
    expect(await fetchFeed("coindesk", undefined, doFetch)).toEqual([item])
    expect(calls[0].url).toBe("/api/news/feed?source=coindesk")
  })
  it("passes the abort signal through", async () => {
    const { doFetch, calls } = fakeFetch({ "/api/news/feed": { status: 200, body: { ok: true, items: [] } } })
    const ctl = new AbortController()
    await fetchFeed("decrypt", ctl.signal, doFetch)
    expect(calls[0].init?.signal).toBe(ctl.signal)
  })
  it("turns the server's fixed codes into plain words", async () => {
    const { doFetch } = fakeFetch({ "/api/news/feed": { status: 429, body: { ok: false, error: "rate_limited" } } })
    await expect(fetchFeed("coindesk", undefined, doFetch)).rejects.toMatchObject({ code: "rate_limited", message: expect.stringMatching(/Too many news requests/) })
  })
  it("is honest about an unreadable reply", async () => {
    const html = fakeFetch({ "/api/news/feed": { status: 500, body: "<html>oops</html>" } })
    await expect(fetchFeed("coindesk", undefined, html.doFetch)).rejects.toThrow("HTTP 500")
    const shape = fakeFetch({ "/api/news/feed": { status: 200, body: { ok: true, items: "nope" } } })
    await expect(fetchFeed("coindesk", undefined, shape.doFetch)).rejects.toThrow("unreadable feed")
    const unknown = fakeFetch({ "/api/news/feed": { status: 502, body: { ok: false, error: "teapot" } } })
    await expect(fetchFeed("coindesk", undefined, unknown.doFetch)).rejects.toThrow("HTTP 502")
  })
})

describe("fetchArticle", () => {
  const article = { title: "Decrypt story", url: "https://decrypt.co/1/a", source: "decrypt", sourceName: "Decrypt", excerpt: "Body." }
  it("returns a well-formed article", async () => {
    const { doFetch, calls } = fakeFetch({ "/api/news/article": { status: 200, body: { ok: true, article } } })
    expect(await fetchArticle("https://decrypt.co/1/a", undefined, doFetch)).toEqual(article)
    expect(calls[0].url).toBe(`/api/news/article?url=${encodeURIComponent("https://decrypt.co/1/a")}`)
  })
  it("refuses a disallowed link before any request", async () => {
    const { doFetch, calls } = fakeFetch({})
    await expect(fetchArticle("https://example.com/a", undefined, doFetch)).rejects.toThrow(NOT_ALLOWED_TEXT)
    expect(calls).toHaveLength(0)
  })
  it("rejects an article whose link is off the allowlist", async () => {
    const { doFetch } = fakeFetch({ "/api/news/article": { status: 200, body: { ok: true, article: { ...article, url: "https://evil.example" } } } })
    await expect(fetchArticle("https://decrypt.co/1/a", undefined, doFetch)).rejects.toBeInstanceOf(NewsFetchError)
  })
})

describe("sourceForUrl", () => {
  it("attaches the fetched article with a clipped excerpt", async () => {
    const article = { title: "T", url: "https://decrypt.co/1/a", source: "decrypt", sourceName: "Decrypt", excerpt: "x".repeat(1500) }
    const { doFetch } = fakeFetch({ "/api/news/article": { status: 200, body: { ok: true, article } } })
    const s = await sourceForUrl("https://decrypt.co/1/a", undefined, doFetch)
    expect(s).toMatchObject({ title: "T", url: article.url, sourceName: "Decrypt", publishedAt: null })
    expect(s.excerpt!.length).toBe(600)
  })
  it("falls back to the feed item when the outlet will not serve the article (CoinDesk 429)", async () => {
    const { doFetch } = fakeFetch({
      "/api/news/article": { status: 502, body: { ok: false, error: "upstream_failed" } },
      "/api/news/feed": { status: 200, body: { ok: true, items: [item] } },
    })
    expect(await sourceForUrl(`${item.url}/?utm_source=x`, undefined, doFetch)).toEqual({
      title: item.title,
      url: item.url,
      sourceName: "CoinDesk",
      excerpt: item.summary,
      publishedAt: item.publishedAt,
    })
  })
  it("says so when the story is in neither", async () => {
    const { doFetch } = fakeFetch({
      "/api/news/article": { status: 502, body: { ok: false, error: "upstream_failed" } },
      "/api/news/feed": { status: 200, body: { ok: true, items: [] } },
    })
    await expect(sourceForUrl("https://www.coindesk.com/other", undefined, doFetch)).rejects.toThrow(
      "CoinDesk would not serve that article. Pick it from the CoinDesk feed instead.",
    )
  })
  it("does not fall back on a rate limit", async () => {
    const { doFetch, calls } = fakeFetch({ "/api/news/article": { status: 429, body: { ok: false, error: "rate_limited" } } })
    await expect(sourceForUrl("https://decrypt.co/1/a", undefined, doFetch)).rejects.toMatchObject({ code: "rate_limited" })
    expect(calls).toHaveLength(1)
  })
  it("refuses a disallowed link with the clear message", async () => {
    await expect(sourceForUrl("https://example.com/a", undefined, fakeFetch({}).doFetch)).rejects.toThrow(NOT_ALLOWED_TEXT)
  })
})
