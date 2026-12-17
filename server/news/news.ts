// News from a fixed allowlist of free, keyless crypto RSS feeds, plus a single article fetch that only
// ever reaches those outlets' own hosts. Read-only GETs; no key, no cookies. Fetched text is untrusted data.
import { NEWS_SOURCE_NAMES, type NewsArticle, type NewsItem, type NewsSourceId } from "../../src/lib/signals/types.ts"
import { readCapped } from "../read-capped.ts"
import { parseArticle, parseFeed } from "./parse.ts"

export const FEEDS: Record<NewsSourceId, { url: string; hosts: string[] }> = {
  coindesk: { url: "https://www.coindesk.com/arc/outboundfeeds/rss/", hosts: ["www.coindesk.com", "coindesk.com"] },
  theblock: { url: "https://www.theblock.co/rss.xml", hosts: ["www.theblock.co", "theblock.co"] },
  decrypt: { url: "https://decrypt.co/feed", hosts: ["decrypt.co", "www.decrypt.co"] },
  cointelegraph: { url: "https://cointelegraph.com/rss", hosts: ["cointelegraph.com", "www.cointelegraph.com"] },
}

export const MAX_ITEMS = 20
export const TIMEOUT_MS = 8000
export const MAX_BYTES = 1024 * 1024
const MAX_REDIRECTS = 3
const MAX_URL = 2000
// A plain client name: no contact details, nothing about the user.
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; Midbook/1.0)", accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }
// Feeds are asked for as what they are, by an RSS client: CoinDesk's bot checkpoint (Vercel) answers 429 with a
// challenge page to any user agent that claims to be a browser ("Mozilla/5.0 ...") but runs no JavaScript.
const FEED_HEADERS = { "user-agent": "Midbook/1.0", accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.8" }

export type NewsFetchError = "upstream_failed" | "bad_response"
type Result<T> = { ok: true; value: T } | { ok: false; error: NewsFetchError }

export const isNewsSource = (s: string): s is NewsSourceId => Object.hasOwn(FEEDS, s)

// The outlet an https URL belongs to, or null. Only the default port, no credentials.
export function sourceOfUrl(raw: string): { url: URL; source: NewsSourceId } | null {
  if (raw.length > MAX_URL) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase()
  const source = (Object.keys(FEEDS) as NewsSourceId[]).find((s) => FEEDS[s].hosts.includes(host))
  return source ? { url, source } : null
}

// Feed links carry tracking parameters (cointelegraph adds utm_*); drop them and the fragment.
function cleanLink(u: URL): string {
  for (const k of [...u.searchParams.keys()]) if (k.toLowerCase().startsWith("utm_")) u.searchParams.delete(k)
  u.hash = ""
  return u.toString()
}

function resolveRedirect(location: string | null, base: URL) {
  if (!location) return null
  try {
    return sourceOfUrl(new URL(location, base).toString())
  } catch {
    return null
  }
}

// GET that follows at most a few redirects by hand, each one only to an allowlisted host of the same outlet.
async function getAllowed(start: URL, source: NewsSourceId, doFetch: typeof globalThis.fetch, headers: Record<string, string>): Promise<Result<{ text: string; type: string }>> {
  let url = start
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: Response
    try {
      res = await doFetch(url.toString(), { redirect: "manual", headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
    } catch {
      return { ok: false, error: "upstream_failed" }
    }
    if (res.status >= 300 && res.status < 400) {
      const target = resolveRedirect(res.headers.get("location"), url)
      if (!target || target.source !== source) return { ok: false, error: "upstream_failed" }
      url = target.url
      continue
    }
    if (!res.ok) return { ok: false, error: "upstream_failed" }
    try {
      const { text } = await readCapped(res, MAX_BYTES)
      return { ok: true, value: { text, type: res.headers.get("content-type") ?? "" } }
    } catch {
      return { ok: false, error: "upstream_failed" }
    }
  }
  return { ok: false, error: "upstream_failed" }
}

export async function fetchFeed(source: NewsSourceId, doFetch: typeof globalThis.fetch): Promise<Result<NewsItem[]>> {
  const r = await getAllowed(new URL(FEEDS[source].url), source, doFetch, FEED_HEADERS)
  if (!r.ok) return r
  if (!/<(rss|feed|rdf:RDF)\b/i.test(r.value.text.slice(0, 4096))) return { ok: false, error: "bad_response" }
  const items: NewsItem[] = []
  for (const raw of parseFeed(r.value.text)) {
    // Links must point back at the same outlet; anything else is dropped.
    const link = sourceOfUrl(raw.link)
    if (!link || link.source !== source) continue
    items.push({ title: raw.title, url: cleanLink(link.url), publishedAt: raw.publishedAt, source, sourceName: NEWS_SOURCE_NAMES[source], summary: raw.summary, image: raw.image })
    if (items.length === MAX_ITEMS) break
  }
  return items.length ? { ok: true, value: items } : { ok: false, error: "bad_response" }
}

export async function fetchArticle(url: URL, source: NewsSourceId, doFetch: typeof globalThis.fetch): Promise<Result<NewsArticle>> {
  const r = await getAllowed(url, source, doFetch, HEADERS)
  if (!r.ok) return r
  if (!/text\/html|application\/xhtml\+xml/i.test(r.value.type)) return { ok: false, error: "bad_response" }
  const { title, excerpt } = parseArticle(r.value.text)
  if (!title && !excerpt) return { ok: false, error: "bad_response" }
  return { ok: true, value: { title, url: cleanLink(url), source, sourceName: NEWS_SOURCE_NAMES[source], excerpt } }
}
