// Read-only Polymarket trends from the public, keyless Gamma API. Nothing here signs, orders or holds funds:
// Polymarket is suggestions and preview only (it has no testnet), so Midbook never executes there.
import { matchUnderlying, type MarketOutcome, type TrendingMarket } from "../../src/lib/signals/types.ts"
import { readCapped } from "../read-capped.ts"

// Active, open crypto markets (tag 21), highest 24h volume first.
export const GAMMA_MARKETS_URL =
  "https://gamma-api.polymarket.com/markets?active=true&closed=false&order=volume24hr&ascending=false&limit=100&tag_id=21"

const TIMEOUT_MS = 8000
const MAX_BYTES = 4 * 1024 * 1024
const MAX_QUESTION = 300
const SLUG = /^[a-z0-9-]{1,200}$/

export type GammaError = "upstream_failed" | "bad_response"
export type GammaResult = { ok: true; markets: TrendingMarket[] } | { ok: false; error: GammaError }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

// Gamma sends outcomes and outcomePrices as JSON-encoded strings ('["Yes","No"]', '["0.22","0.78"]').
function stringArray(v: unknown): string[] | null {
  if (typeof v !== "string") return null
  let parsed: unknown
  try {
    parsed = JSON.parse(v)
  } catch {
    return null
  }
  return Array.isArray(parsed) && parsed.every((x) => typeof x === "string") ? parsed : null
}

function outcomesOf(m: Record<string, unknown>): MarketOutcome[] | null {
  const names = stringArray(m.outcomes)
  const prices = stringArray(m.outcomePrices)?.map(Number)
  if (!names || !prices || names.length < 2 || names.length !== prices.length) return null
  if (prices.some((p) => !Number.isFinite(p) || p < 0 || p > 1)) return null
  if (names.some((n) => n.length === 0 || n.length > 60)) return null
  return names.map((name, i) => ({ name, price: prices[i] }))
}

const httpsImage = (v: unknown) => (typeof v === "string" && v.length <= 600 && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null)

// One Gamma market, rebuilt from known fields only. null when anything needed is missing, malformed
// or not about a supported underlying.
export function normalizeMarket(m: unknown): TrendingMarket | null {
  if (!isObject(m) || m.closed === true || m.active === false) return null
  const id = typeof m.id === "string" || typeof m.id === "number" ? String(m.id) : ""
  const question = typeof m.question === "string" ? m.question.replace(/\s+/g, " ").trim() : ""
  const slug = typeof m.slug === "string" ? m.slug : ""
  if (!/^\d{1,20}$/.test(id) || !question || question.length > MAX_QUESTION || !SLUG.test(slug)) return null
  const outcomes = outcomesOf(m)
  const underlying = matchUnderlying(question)
  if (!outcomes || !underlying) return null
  const events = Array.isArray(m.events) ? m.events : []
  const eventSlug = isObject(events[0]) && typeof events[0].slug === "string" && SLUG.test(events[0].slug) ? events[0].slug : slug
  const volume = Number(m.volume24hr ?? 0)
  const end = typeof m.endDate === "string" ? Date.parse(m.endDate) : NaN
  return {
    id,
    question,
    slug,
    url: `https://polymarket.com/event/${eventSlug}`,
    image: httpsImage(m.image) ?? httpsImage(m.icon),
    outcomes,
    volume24h: Number.isFinite(volume) && volume > 0 ? volume : 0,
    endDate: Number.isFinite(end) ? new Date(end).toISOString() : null,
    underlying,
  }
}

export function normalizeMarkets(body: unknown): TrendingMarket[] | null {
  if (!Array.isArray(body)) return null
  return body.map(normalizeMarket).filter((m) => m !== null)
}

// One GET to Gamma. The upstream error body is never read into the reply.
export async function fetchTrending(doFetch: typeof globalThis.fetch): Promise<GammaResult> {
  let res: Response
  try {
    res = await doFetch(GAMMA_MARKETS_URL, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } })
  } catch {
    return { ok: false, error: "upstream_failed" }
  }
  if (!res.ok) return { ok: false, error: "upstream_failed" }
  let body: unknown
  try {
    const { text, truncated } = await readCapped(res, MAX_BYTES)
    if (truncated) return { ok: false, error: "bad_response" }
    body = JSON.parse(text)
  } catch {
    return { ok: false, error: "bad_response" }
  }
  const markets = normalizeMarkets(body)
  return markets ? { ok: true, markets } : { ok: false, error: "bad_response" }
}
