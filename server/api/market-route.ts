// GET /api/market/reference?coins=BTC,ETH: CoinGecko USD reference prices for the hedge preview, cached 60 s per coin
// set. On a 429, timeout or 5xx the last good reply is served with stale: true (else 502 upstream_failed), and after a
// 429 CoinGecko is not called again for 60 s. Guards like the tokens route: origin allowlist, same-origin GET, per-IP
// limit (MIDBOOK_MARKET_RATE_LIMIT, default 30, per MIDBOOK_MARKET_RATE_WINDOW_MS, default 60 s).
// COINGECKO_DEMO_API_KEY is optional, server-side only, and goes upstream only as a header.
import type { IncomingMessage, ServerResponse } from "node:http"
import type { RateWindows } from "../explain-guard.ts"
import { inflight } from "../inflight.ts"
import { fetchReference, parseCoins, type CgPrice, type CgResult } from "../market/reference.ts"
import { fail, sendReply, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>
export type MarketOptions = { env: Env; fetch: typeof globalThis.fetch; offline?: boolean; now?: () => number }

const TTL_MS = 60_000
const BACKOFF_MS = 60_000
const windows: RateWindows = new Map()
const cache = new Map<string, { at: number; prices: CgPrice[] }>()
const pending = new Map<string, Promise<CgResult>>()
let backoffUntil = 0

export function resetMarketForTests() {
  windows.clear()
  cache.clear()
  pending.clear()
  backoffUntil = 0
}

export async function handleReference(req: { method?: string; url?: string }, { env, fetch: doFetch, offline = false, now = Date.now }: MarketOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  const coins = parseCoins(new URL(req.url ?? "", "http://x").searchParams.get("coins"))
  if (!coins) return fail(400, "invalid_coins")
  if (offline) return fail(502, "upstream_failed")
  const key = coins.join(",")
  const hit = cache.get(key)
  const reply = (c: { at: number; prices: CgPrice[] }, stale: boolean): Reply => ({
    status: 200,
    json: { ok: true, prices: c.prices.map((p) => ({ coin: p.coin, cgPriceUsd: p.cgPriceUsd, lastUpdatedAt: p.lastUpdatedAt, fetchedAt: c.at, stale })) },
  })
  if (hit && now() - hit.at < TTL_MS) return reply(hit, false)
  const lastGood = () => (hit ? reply(hit, true) : fail(502, "upstream_failed"))
  if (now() < backoffUntil) return lastGood()
  const r = await inflight(pending, key, () => fetchReference(coins, doFetch, env.COINGECKO_DEMO_API_KEY?.trim() || undefined))
  if (!r.ok) {
    if (r.rateLimited) backoffUntil = now() + BACKOFF_MS
    return lastGood()
  }
  const fresh = { at: now(), prices: r.prices }
  cache.set(key, fresh)
  return reply(fresh, false)
}

export async function handleReferenceHttp(req: IncomingMessage, res: ServerResponse, opts: MarketOptions) {
  const refused = guard(req, { env: opts.env, now: opts.now }, { windows, prefix: "MIDBOOK_MARKET", defaultLimit: 30, sameOriginGet: true })
  sendReply(req, res, refused ?? (await handleReference(req, opts)))
}
