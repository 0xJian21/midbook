// Trending tokens from CoinGecko's public, keyless API (v4 Track 2): the trending list, then one markets call for
// prices, 24h change and a 7-day sparkline. Read-only GETs; every field is rebuilt and capped. Untrusted data.
import type { TrendingToken } from "../../src/lib/signals/types.ts"
import { readCapped } from "../read-capped.ts"

export const TRENDING_URL = "https://api.coingecko.com/api/v3/search/trending"
export const MARKETS_URL = "https://api.coingecko.com/api/v3/coins/markets"
const TIMEOUT_MS = 8000
const MAX_BYTES = 2 * 1024 * 1024
export const MAX_TOKENS = 10
const ID = /^[a-z0-9-]{1,80}$/

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)
const httpsImage = (v: unknown) => (typeof v === "string" && v.length <= 600 && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null)
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, max) : "")

async function getJson(url: string, doFetch: typeof fetch): Promise<unknown> {
  const res = await doFetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } })
  if (!res.ok) throw new Error("upstream_failed")
  const { text: body, truncated } = await readCapped(res, MAX_BYTES)
  if (truncated) throw new Error("bad_response")
  return JSON.parse(body)
}

// Every sixth point of the hourly 7-day series: enough for a sparkline.
const thin = (xs: number[]) => xs.filter((_, i) => i % 4 === 0 || i === xs.length - 1).slice(-42)

export async function fetchTrendingTokens(doFetch: typeof fetch): Promise<{ ok: true; tokens: TrendingToken[] } | { ok: false; error: "upstream_failed" | "bad_response" }> {
  let trending: unknown
  try {
    trending = await getJson(TRENDING_URL, doFetch)
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message === "bad_response" ? "bad_response" : "upstream_failed" }
  }
  const coins = isRecord(trending) && Array.isArray(trending.coins) ? trending.coins : null
  if (!coins) return { ok: false, error: "bad_response" }
  const ids = coins
    .map((c) => (isRecord(c) && isRecord(c.item) && typeof c.item.id === "string" && ID.test(c.item.id) ? c.item.id : null))
    .filter((x): x is string => x !== null)
    .slice(0, MAX_TOKENS)
  if (ids.length === 0) return { ok: false, error: "bad_response" }
  let markets: unknown
  try {
    markets = await getJson(`${MARKETS_URL}?vs_currency=usd&ids=${ids.join(",")}&sparkline=true&price_change_percentage=24h`, doFetch)
  } catch {
    return { ok: false, error: "upstream_failed" }
  }
  if (!Array.isArray(markets)) return { ok: false, error: "bad_response" }
  const byId = new Map(markets.filter(isRecord).map((m) => [m.id, m]))
  const tokens: TrendingToken[] = []
  for (const id of ids) {
    const m = byId.get(id)
    if (!m) continue
    const symbol = text(m.symbol, 16).toUpperCase()
    const name = text(m.name, 60)
    if (!symbol || !name) continue
    const prices = isRecord(m.sparkline_in_7d) && Array.isArray(m.sparkline_in_7d.price) ? m.sparkline_in_7d.price.map(num).filter((x): x is number => x !== null) : []
    tokens.push({ id, symbol, name, image: httpsImage(m.image), priceUsd: num(m.current_price), change24h: num(m.price_change_percentage_24h), sparkline: thin(prices) })
  }
  return tokens.length ? { ok: true, tokens } : { ok: false, error: "bad_response" }
}
