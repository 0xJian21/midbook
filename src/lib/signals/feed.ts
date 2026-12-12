// The signals feed (v4): news from the four outlets, live Polymarket markets and trending tokens, loaded together and
// shared by the right panel and the empty chat. Cached for two minutes per page. Every string is untrusted data.
import { fetchFeed, isItem } from "./news"
import { fetchTrending, parseMarket } from "./polymarket"
import { fetchTrendingTokens, parseToken } from "./tokens"
import { NEWS_SOURCES, SIGNAL_UNDERLYINGS, mentions, type NewsItem, type TrendingMarket, type TrendingToken } from "./types"

export type Feed = { news: NewsItem[]; markets: TrendingMarket[]; tokens: TrendingToken[]; failed: ("news" | "markets" | "tokens")[] }

const TTL = 120_000
let cached: { at: number; feed: Promise<Feed> } | null = null

export function loadFeed(force = false): Promise<Feed> {
  if (!force && cached && Date.now() - cached.at < TTL) return cached.feed
  const feed = (async (): Promise<Feed> => {
    const [news, markets, tokens] = await Promise.allSettled([
      Promise.allSettled(NEWS_SOURCES.map((s) => fetchFeed(s))).then((rs) => {
        const seen = new Set<string>()
        // One card per story, even when two outlets' feeds carry the same link.
        const ok = rs.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((i) => !seen.has(i.url) && seen.add(i.url))
        if (ok.length === 0) throw new Error("no news")
        return ok.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      }),
      fetchTrending(SIGNAL_UNDERLYINGS, new AbortController().signal).then((t) => t.markets),
      fetchTrendingTokens(),
    ])
    const failed: Feed["failed"] = []
    if (news.status === "rejected") failed.push("news")
    if (markets.status === "rejected") failed.push("markets")
    if (tokens.status === "rejected") failed.push("tokens")
    return {
      news: news.status === "fulfilled" ? news.value : [],
      markets: markets.status === "fulfilled" ? markets.value : [],
      tokens: tokens.status === "fulfilled" ? tokens.value : [],
      failed,
    }
  })()
  cached = { at: Date.now(), feed }
  feed.then(
    (f) => typeof sessionStorage !== "undefined" && sessionStorage.setItem(LAST_KEY, JSON.stringify({ at: Date.now(), f })),
    () => (cached = null),
  )
  return feed
}

// The last feed read in this tab (10 minutes at most), shown at once while a fresh read runs. Parsed again like a
// fresh reply, so a link or image that does not pass the same checks never renders from storage.
const LAST_KEY = "midbook.feed.v1"
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
export function lastFeed(): Feed | null {
  if (typeof sessionStorage === "undefined") return null
  let x: { at?: unknown; f?: Partial<Record<keyof Feed, unknown>> } | null
  try {
    x = JSON.parse(sessionStorage.getItem(LAST_KEY) ?? "null")
  } catch {
    return null
  }
  if (!x?.f || typeof x.at !== "number" || !(Date.now() - x.at < 600_000)) return null
  return {
    news: list(x.f.news).filter(isItem),
    markets: list(x.f.markets).map(parseMarket).filter((m): m is TrendingMarket => m !== null),
    tokens: list(x.f.tokens).map(parseToken).filter((t): t is TrendingToken => t !== null),
    failed: list(x.f.failed).filter((s): s is Feed["failed"][number] => s === "news" || s === "markets" || s === "tokens"),
  }
}

export const resetFeedForTests = () => {
  cached = null
}

// Does this text mention one of the coins (ticker or, for the four majors, the name)?
export function aboutCoins(text: string, coins: string[]): boolean {
  return coins.some((c) => mentions(text, c) || new RegExp(`\\b${c.replace(/[^A-Za-z0-9]/g, "")}\\b`).test(text))
}

export function timeAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return ""
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000))
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`
}
