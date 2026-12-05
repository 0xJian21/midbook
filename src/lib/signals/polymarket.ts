// Browser client for GET /api/polymarket/trending (read-only Polymarket trends from the server's Gamma read).
// The reply is parsed strictly: anything malformed is an error, never a partly guessed list, and every
// failure becomes a plain-words message. Market text is untrusted third-party data: shown, never followed.
import { isSignalUnderlying, type MarketOutcome, type SignalUnderlying, type TrendingMarket } from "./types.ts"

// Only links to a market page on polymarket.com are ever rendered.
const MARKET_URL = /^https:\/\/polymarket\.com\/event\/[a-z0-9-]{1,200}$/

const ERROR_TEXT: Record<string, string> = {
  invalid_underlyings: "the server refused the list of underlyings",
  upstream_failed: "Polymarket's public API did not answer",
  bad_response: "Polymarket's public API sent an unreadable reply",
  method_not_allowed: "the server refused the request method",
  forbidden: "the server refused this page's origin",
  rate_limited: "too many requests, try again in a minute",
}

export class TrendingError extends Error {}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const isText = (x: unknown, max: number): x is string => typeof x === "string" && x.length > 0 && x.length <= max

function parseOutcome(x: unknown): MarketOutcome | null {
  if (!isRecord(x) || !isText(x.name, 60) || typeof x.price !== "number" || !(x.price >= 0 && x.price <= 1)) return null
  return { name: x.name, price: x.price }
}

// One market from the reply, rebuilt from known fields only. null when anything is missing or out of shape.
export function parseMarket(x: unknown): TrendingMarket | null {
  if (!isRecord(x)) return null
  const { id, question, slug, url, volume24h, endDate, underlying } = x
  if (!isText(id, 20) || !isText(question, 300) || !isText(slug, 200) || typeof url !== "string" || !MARKET_URL.test(url)) return null
  if (typeof volume24h !== "number" || !Number.isFinite(volume24h) || volume24h < 0) return null
  if (endDate !== null && (typeof endDate !== "string" || !Number.isFinite(Date.parse(endDate)))) return null
  if (typeof underlying !== "string" || !isSignalUnderlying(underlying)) return null
  if (!Array.isArray(x.outcomes) || x.outcomes.length < 2) return null
  const outcomes = x.outcomes.map(parseOutcome)
  if (outcomes.some((o) => o === null)) return null
  const image = typeof x.image === "string" && /^https:\/\/[^\s"'<>]{1,600}$/.test(x.image) ? x.image : null
  return { id, question, slug, url, outcomes: outcomes as MarketOutcome[], volume24h, endDate, underlying, ...(image ? { image } : {}) }
}

export type Trending = { markets: TrendingMarket[]; fetchedAt: number }

// The whole reply, or a TrendingError with the reason in plain words.
export function parseTrendingReply(body: unknown, httpStatus: number): Trending {
  if (isRecord(body) && body.ok === false && typeof body.error === "string") {
    throw new TrendingError(ERROR_TEXT[body.error] ?? `the server answered HTTP ${httpStatus}`)
  }
  if (!isRecord(body) || body.ok !== true || !Array.isArray(body.markets) || typeof body.fetchedAt !== "number") {
    throw new TrendingError(httpStatus === 200 ? "the server sent an unreadable reply" : `the server answered HTTP ${httpStatus}`)
  }
  const markets = body.markets.map(parseMarket)
  if (markets.some((m) => m === null)) throw new TrendingError("the server sent an unreadable market")
  return { markets: markets as TrendingMarket[], fetchedAt: body.fetchedAt }
}

export async function fetchTrending(underlyings: readonly SignalUnderlying[], signal: AbortSignal, doFetch: typeof fetch = fetch): Promise<Trending> {
  const query = underlyings.length ? `?underlyings=${underlyings.join(",")}` : ""
  let res: Response
  try {
    res = await doFetch(`/api/polymarket/trending${query}`, { signal })
  } catch (e) {
    if (signal.aborted) throw e
    throw new TrendingError("the Midbook server could not be reached")
  }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw new TrendingError(`the server answered HTTP ${res.status} without a readable body`)
  }
  return parseTrendingReply(body, res.status)
}

// "22% YES" style: the Yes price for a binary market, else the leading outcome.
export function headlineOdds(m: TrendingMarket): { outcome: string; price: number } {
  const yes = m.outcomes.find((o) => o.name.toLowerCase() === "yes")
  const top = yes ?? [...m.outcomes].sort((a, b) => b.price - a.price)[0]
  return { outcome: top.name, price: top.price }
}
