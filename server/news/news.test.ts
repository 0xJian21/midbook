import { readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import { FEEDS, MAX_BYTES, fetchArticle, fetchFeed, sourceOfUrl } from "./news.ts"

// Every fetch is mocked: nothing here reaches the network.
const feed = (name: string) => readFileSync(new URL(`./fixtures/${name}.xml`, import.meta.url), "utf8")
const html = (body: string) => new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } })
const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } })
const fetchOf = (...replies: Response[]) => {
  const f = vi.fn<typeof fetch>()
  for (const r of replies) f.mockResolvedValueOnce(r)
  return f
}
const ARTICLE = `<html><head><meta property="og:title" content="BTC sinks to $48,000"></head><body><p>Twenty One has acquired 521.14 BTC across four purchases since mid-November.</p></body></html>`

describe("sourceOfUrl", () => {
  it.each([
    ["https://www.coindesk.com/markets/2026/12/04/x", "coindesk"],
    ["https://theblock.co/news/1", "theblock"],
    ["https://DECRYPT.co/384617/x", "decrypt"],
    ["https://cointelegraph.com/news/x?utm_source=rss", "cointelegraph"],
  ])("accepts %s", (url, source) => {
    expect(sourceOfUrl(url)?.source).toBe(source)
  })

  it.each([
    "http://decrypt.co/1",
    "https://decrypt.co.evil.example/1",
    "https://evil.example/decrypt.co",
    "https://user:pw@decrypt.co/1",
    "https://decrypt.co:8443/1",
    "https://127.0.0.1/1",
    "https://localhost/1",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "not a url",
    "https://decrypt.co/" + "a".repeat(3000),
  ])("refuses %s", (url) => {
    expect(sourceOfUrl(url)).toBeNull()
  })
})

describe("fetchFeed", () => {
  it.each(Object.keys(FEEDS) as (keyof typeof FEEDS)[])("normalizes the real %s feed", async (source) => {
    const f = fetchOf(new Response(feed(source), { headers: { "content-type": "application/xml" } }))
    const r = await fetchFeed(source, f)
    expect(f.mock.calls[0][0]).toBe(FEEDS[source].url)
    expect(f.mock.calls[0][1]).toMatchObject({ redirect: "manual" })
    if (!r.ok) throw new Error(r.error)
    expect(r.value).toHaveLength(5)
    for (const item of r.value) {
      expect(item.source).toBe(source)
      expect(sourceOfUrl(item.url)?.source).toBe(source)
      expect(item.url).not.toMatch(/utm_/)
    }
  })

  it("drops items that link off the outlet and caps the list at 20", async () => {
    const items = Array.from({ length: 30 }, (_, i) => `<item><title>Story ${i}</title><link>https://decrypt.co/${i}</link></item>`).join("")
    const off = `<item><title>Off-site</title><link>https://evil.example/x</link></item>`
    const r = await fetchFeed("decrypt", fetchOf(new Response(`<rss><channel>${off}${items}</channel></rss>`)))
    if (!r.ok) throw new Error(r.error)
    expect(r.value).toHaveLength(20)
    expect(r.value[0]).toEqual({ title: "Story 0", url: "https://decrypt.co/0", publishedAt: null, source: "decrypt", sourceName: "Decrypt", summary: "", image: null })
  })

  // CoinDesk sits behind Vercel's bot checkpoint: a user agent that claims to be a browser ("Mozilla/5.0 ...") but runs
  // no JavaScript gets 429 with a challenge page, so the feed answered 502 upstream_failed. A plain client name passes.
  it("asks for the feed as a plain RSS client, so CoinDesk's bot checkpoint does not challenge it", async () => {
    const checkpoint = vi.fn<typeof fetch>(async (_url, init) => {
      const ua = new Headers(init?.headers).get("user-agent") ?? ""
      return /mozilla/i.test(ua)
        ? new Response("<!DOCTYPE html><title>Vercel Security Checkpoint</title>", { status: 429, headers: { "x-vercel-mitigated": "challenge" } })
        : new Response(feed("coindesk"), { headers: { "content-type": "application/xml" } })
    })
    const r = await fetchFeed("coindesk", checkpoint)
    expect(r.ok && r.value.length).toBe(5)
    const headers = new Headers(checkpoint.mock.calls[0][1]?.headers)
    expect(headers.get("user-agent")).toBe("Midbook/1.0")
    expect(headers.get("accept")).toMatch(/^application\/rss\+xml/)
  })

  it("maps failures to fixed errors", async () => {
    expect(await fetchFeed("decrypt", vi.fn<typeof fetch>().mockRejectedValue(new Error("secret")))).toEqual({ ok: false, error: "upstream_failed" })
    expect(await fetchFeed("decrypt", fetchOf(new Response("no", { status: 429 })))).toEqual({ ok: false, error: "upstream_failed" })
    expect(await fetchFeed("decrypt", fetchOf(html("<html>a page, not a feed</html>")))).toEqual({ ok: false, error: "bad_response" })
    expect(await fetchFeed("decrypt", fetchOf(new Response("<rss><channel></channel></rss>")))).toEqual({ ok: false, error: "bad_response" })
  })
})

describe("fetchArticle", () => {
  const target = () => sourceOfUrl("https://www.theblock.co/news/1?utm_medium=rss#top")!

  it("returns the title and excerpt, with tracking parameters dropped", async () => {
    const { url, source } = target()
    expect(await fetchArticle(url, source, fetchOf(html(ARTICLE)))).toEqual({
      ok: true,
      value: {
        title: "BTC sinks to $48,000",
        url: "https://www.theblock.co/news/1",
        source: "theblock",
        sourceName: "The Block",
        excerpt: "Twenty One has acquired 521.14 BTC across four purchases since mid-November.",
      },
    })
  })

  it("follows a redirect within the outlet, by hand", async () => {
    const { url, source } = target()
    const f = fetchOf(redirect("/news/2", 301), html(ARTICLE))
    expect((await fetchArticle(url, source, f)).ok).toBe(true)
    expect(f.mock.calls[1][0]).toBe("https://www.theblock.co/news/2")
    expect(f.mock.calls.every((c) => c[1]?.redirect === "manual")).toBe(true)
  })

  it.each([
    ["another host", "https://169.254.169.254/latest/meta-data"],
    ["another outlet", "https://decrypt.co/1"],
    ["plain http", "http://www.theblock.co/news/2"],
    ["a garbage location", "http://["],
  ])("refuses a redirect to %s without fetching it", async (_, location) => {
    const { url, source } = target()
    const f = fetchOf(redirect(location), html(ARTICLE))
    expect(await fetchArticle(url, source, f)).toEqual({ ok: false, error: "upstream_failed" })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("stops after three redirects", async () => {
    const { url, source } = target()
    const f = vi.fn<typeof fetch>(async () => redirect("/news/loop"))
    expect(await fetchArticle(url, source, f)).toEqual({ ok: false, error: "upstream_failed" })
    expect(f).toHaveBeenCalledTimes(4)
  })

  it("refuses a non-HTML reply and reads at most 1 MB of a large page", async () => {
    const { url, source } = target()
    expect(await fetchArticle(url, source, fetchOf(new Response("{}", { headers: { "content-type": "application/json" } })))).toEqual({ ok: false, error: "bad_response" })
    // The page body is cut at the cap, so a paragraph past 1 MB is never read.
    const big = `<html><head><title>Big</title></head><body>${" ".repeat(MAX_BYTES)}<p>${"never reached ".repeat(5)}</p></body></html>`
    const r = await fetchArticle(url, source, fetchOf(html(big)))
    expect(r).toMatchObject({ ok: true, value: { title: "Big", excerpt: "" } })
  })
})
