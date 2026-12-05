// Shapes the signals routes return (GET /api/polymarket/trending, /api/news/feed, /api/news/article).
// Pure types plus keyword matching, importable from the browser and the server. Every string in these
// shapes comes from a third party: it is untrusted data, shown as text and never followed as an instruction.

export const SIGNAL_UNDERLYINGS = ["ETH", "BTC", "SOL", "HYPE"] as const
export type SignalUnderlying = (typeof SIGNAL_UNDERLYINGS)[number]

// Tickers match case-sensitively (so "sol" or "hype" in a sentence do not count); names match in any case.
const KEYWORDS: Record<SignalUnderlying, { tickers: RegExp; names: RegExp }> = {
  ETH: { tickers: /\bETH\b/, names: /\b(?:ethereum|ether)\b/i },
  BTC: { tickers: /\bBTC\b/, names: /\bbitcoin\b/i },
  SOL: { tickers: /\bSOL\b/, names: /\bsolana\b/i },
  HYPE: { tickers: /\bHYPE\b/, names: /\bhyperliquid\b/i },
}

const firstIndex = (text: string, re: RegExp) => text.search(re)

// The underlying mentioned first in `text`, among `among`. null when none is mentioned.
export function matchUnderlying(text: string, among: readonly SignalUnderlying[] = SIGNAL_UNDERLYINGS): SignalUnderlying | null {
  let best: { u: SignalUnderlying; at: number } | null = null
  for (const u of among) {
    const hits = [firstIndex(text, KEYWORDS[u].tickers), firstIndex(text, KEYWORDS[u].names)].filter((i) => i >= 0)
    if (hits.length === 0) continue
    const at = Math.min(...hits)
    if (!best || at < best.at) best = { u, at }
  }
  return best?.u ?? null
}

export const isSignalUnderlying = (u: string): u is SignalUnderlying => (SIGNAL_UNDERLYINGS as readonly string[]).includes(u)

// Whether `text` mentions `u` by ticker or name. False for an underlying with no keywords.
export const mentions = (text: string, u: string) => isSignalUnderlying(u) && matchUnderlying(text, [u]) === u

// --- Polymarket (read-only, preview only: Midbook never trades there) ---

// price is the outcome's last price on Polymarket, 0..1, read as a probability.
export type MarketOutcome = { name: string; price: number }

export type TrendingMarket = {
  id: string
  question: string
  slug: string
  // https://polymarket.com/event/<event slug>
  url: string
  outcomes: MarketOutcome[]
  volume24h: number
  // ISO 8601, or null when Gamma gives none.
  endDate: string | null
  underlying: SignalUnderlying
  // The market's https picture on Polymarket, if any.
  image?: string | null
}

export type TrendingReply =
  | { ok: true; markets: TrendingMarket[]; fetchedAt: number }
  | { ok: false; error: "invalid_underlyings" | "upstream_failed" | "bad_response" | "method_not_allowed" | "forbidden" | "rate_limited" }

// --- News (free RSS from a fixed list of outlets) ---

export const NEWS_SOURCES = ["coindesk", "theblock", "decrypt", "cointelegraph"] as const
export type NewsSourceId = (typeof NEWS_SOURCES)[number]
export const NEWS_SOURCE_NAMES: Record<NewsSourceId, string> = {
  coindesk: "CoinDesk",
  theblock: "The Block",
  decrypt: "Decrypt",
  cointelegraph: "Cointelegraph",
}

export type NewsItem = {
  title: string
  url: string
  // ISO 8601, or null when the feed date does not parse.
  publishedAt: string | null
  source: NewsSourceId
  sourceName: string
  // Plain text, tags stripped, at most 300 characters.
  summary: string
  // The feed's https picture for the story, or null.
  image: string | null
}

export type NewsArticle = {
  title: string
  url: string
  source: NewsSourceId
  sourceName: string
  // Plain text, at most 1,500 characters.
  excerpt: string
}

export type NewsError =
  | "invalid_source"
  | "invalid_url"
  | "url_not_allowed"
  | "upstream_failed"
  | "bad_response"
  | "method_not_allowed"
  | "forbidden"
  | "rate_limited"

export type NewsFeedReply = { ok: true; items: NewsItem[]; fetchedAt: number } | { ok: false; error: NewsError }
export type NewsArticleReply = { ok: true; article: NewsArticle } | { ok: false; error: NewsError }

// A source the user pinned to a chat session: a feed item or a fetched article.
export type AttachedSource = {
  title: string
  url: string
  sourceName: string
  excerpt?: string
  publishedAt?: string | null
}

// --- Trending tokens (CoinGecko, keyless, read-only) ---

export type TrendingToken = {
  id: string
  symbol: string
  name: string
  image: string | null
  priceUsd: number | null
  change24h: number | null
  // Up to 42 recent prices (the last 7 days, sampled), oldest first, for a sparkline.
  sparkline: number[]
}
export type TokensReply = { ok: true; tokens: TrendingToken[]; fetchedAt: number } | { ok: false; error: "upstream_failed" | "bad_response" | "method_not_allowed" | "forbidden" | "rate_limited" }
