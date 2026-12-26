// Browser side of GET /api/tokens/trending: CoinGecko trending tokens, rebuilt from known fields. Untrusted data.
import type { TrendingToken } from "./types"
import { numberFormat } from "../numberFormat"

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)

export function parseToken(x: unknown): TrendingToken | null {
  if (typeof x !== "object" || x === null) return null
  const t = x as Record<string, unknown>
  if (typeof t.id !== "string" || typeof t.symbol !== "string" || typeof t.name !== "string" || !t.symbol || t.symbol.length > 16) return null
  const image = typeof t.image === "string" && /^https:\/\/[^\s"'<>]{1,600}$/.test(t.image) ? t.image : null
  const sparkline = Array.isArray(t.sparkline) ? t.sparkline.map(num).filter((v): v is number => v !== null).slice(-60) : []
  return { id: t.id.slice(0, 80), symbol: t.symbol, name: t.name.slice(0, 60), image, priceUsd: num(t.priceUsd), change24h: num(t.change24h), sparkline }
}

export async function fetchTrendingTokens(signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<TrendingToken[]> {
  const res = await doFetch("/api/tokens/trending", { signal })
  const body = (await res.json().catch(() => null)) as { ok?: boolean; tokens?: unknown[] } | null
  if (!res.ok || !body?.ok || !Array.isArray(body.tokens)) throw new Error("Trending tokens are unavailable right now.")
  return body.tokens.map(parseToken).filter((t): t is TrendingToken => t !== null)
}

const compact = numberFormat({ notation: "compact", maximumFractionDigits: 2 })
export function tokenPrice(p: number | null): string {
  if (p === null) return "—"
  if (p >= 1000) return `$${compact(p)}`
  if (p >= 1) return `$${p.toFixed(2)}`
  return `$${p.toPrecision(3)}`
}
