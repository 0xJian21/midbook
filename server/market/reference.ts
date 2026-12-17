// CoinGecko reference prices for the hedge preview: one keyless (or Demo-key) simple/price call for a fixed coin
// allowlist. Read-only GET; every field is rebuilt and non-finite prices are dropped. Untrusted data.
import { underlyingOf } from "../../src/lib/hedge.ts"
import { readCapped } from "../read-capped.ts"

export const PRICE_URL = "https://api.coingecko.com/api/v3/simple/price"
const TIMEOUT_MS = 8000
const MAX_BYTES = 64 * 1024

export const CG_IDS: Readonly<Record<string, string>> = { BTC: "bitcoin", ETH: "ethereum", SOL: "solana", HYPE: "hyperliquid", PUMP: "pump-fun" }

export type CgPrice = { coin: string; cgPriceUsd: number; lastUpdatedAt: number | null }
export type CgResult = { ok: true; prices: CgPrice[] } | { ok: false; rateLimited: boolean }

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)

// Hyperliquid coins (UBTC counts as BTC) to the allowlisted underlyings, deduped and sorted. Null if any is unlisted.
export function parseCoins(raw: string | null): string[] | null {
  const coins = (raw ?? "").split(",").map((c) => underlyingOf(c.trim().toUpperCase()))
  const unique = [...new Set(coins)].sort()
  return unique.length > 0 && unique.length <= Object.keys(CG_IDS).length && unique.every((c) => Object.hasOwn(CG_IDS, c)) ? unique : null
}

export async function fetchReference(coins: string[], doFetch: typeof fetch, apiKey?: string): Promise<CgResult> {
  const headers: Record<string, string> = { accept: "application/json" }
  if (apiKey) headers["x-cg-demo-api-key"] = apiKey
  const url = `${PRICE_URL}?ids=${coins.map((c) => CG_IDS[c]).join(",")}&vs_currencies=usd&include_last_updated_at=true`
  try {
    const res = await doFetch(url, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS), headers })
    if (!res.ok) return { ok: false, rateLimited: res.status === 429 }
    const { text, truncated } = await readCapped(res, MAX_BYTES)
    if (truncated) return { ok: false, rateLimited: false }
    const body: unknown = JSON.parse(text)
    if (!isRecord(body)) return { ok: false, rateLimited: false }
    const prices: CgPrice[] = []
    for (const coin of coins) {
      const row = body[CG_IDS[coin]]
      if (!isRecord(row) || typeof row.usd !== "number" || !Number.isFinite(row.usd) || row.usd <= 0) continue
      const at = row.last_updated_at
      prices.push({ coin, cgPriceUsd: row.usd, lastUpdatedAt: typeof at === "number" && Number.isFinite(at) ? at : null })
    }
    return prices.length ? { ok: true, prices } : { ok: false, rateLimited: false }
  } catch {
    return { ok: false, rateLimited: false }
  }
}
