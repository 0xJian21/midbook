// GET /api/polymarket/trending for the Vite dev server and the production server. Read-only: one keyless GET to
// Polymarket's Gamma API, cached for 60 s. No key, no signing, no order: Polymarket is preview only.
// Guards, before any upstream call: the explain origin allowlist (a same-origin browser GET passes via
// `Sec-Fetch-Site: same-origin`) and a per-IP limit (MIDBOOK_POLYMARKET_RATE_LIMIT, default 30, per
// MIDBOOK_POLYMARKET_RATE_WINDOW_MS, default 60 s). Fixed error codes only.
import type { IncomingMessage, ServerResponse } from "node:http"
import { isSignalUnderlying, SIGNAL_UNDERLYINGS, type SignalUnderlying, type TrendingMarket } from "../../src/lib/signals/types.ts"
import type { RateWindows } from "../explain-guard.ts"
import { inflight } from "../inflight.ts"
import { fetchTrending, type GammaResult } from "../polymarket/gamma.ts"
import { fail, sendReply, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>
export type PolymarketOptions = { env: Env; fetch: typeof globalThis.fetch; offline?: boolean; now?: () => number }

const TTL_MS = 60_000
// Per underlying, so a busy BTC tape does not crowd out ETH, SOL and HYPE.
export const MAX_PER_UNDERLYING = 5

const windows: RateWindows = new Map()
// One upstream list for every query (the filter runs per request). Successes only, so a failure is retried.
let cache: { at: number; markets: TrendingMarket[] } | null = null
const pending = new Map<string, Promise<GammaResult>>()

export const resetPolymarketForTests = () => {
  windows.clear()
  cache = null
}

function parseUnderlyings(raw: string | null): SignalUnderlying[] | null {
  if (raw === null || raw === "") return [...SIGNAL_UNDERLYINGS]
  const list = raw.split(",").map((s) => s.trim().toUpperCase())
  if (list.length > SIGNAL_UNDERLYINGS.length || !list.every(isSignalUnderlying)) return null
  return [...new Set(list)]
}

export function pickTrending(markets: TrendingMarket[], underlyings: SignalUnderlying[]): TrendingMarket[] {
  const count = new Map<string, number>()
  return [...markets]
    .sort((a, b) => b.volume24h - a.volume24h)
    .filter((m) => {
      if (!underlyings.includes(m.underlying)) return false
      const n = count.get(m.underlying) ?? 0
      count.set(m.underlying, n + 1)
      return n < MAX_PER_UNDERLYING
    })
}

// GET /api/polymarket/trending?underlyings=ETH,BTC,SOL,HYPE (default: all four). Offline (Playwright) never reaches the network.
export async function handleTrending(req: { method?: string; url?: string }, { fetch: doFetch, offline = false, now = Date.now }: PolymarketOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  const underlyings = parseUnderlyings(new URL(req.url ?? "", "http://x").searchParams.get("underlyings"))
  if (!underlyings) return fail(400, "invalid_underlyings")
  if (offline) return fail(502, "upstream_failed")
  if (!cache || now() - cache.at >= TTL_MS) {
    const r = await inflight(pending, "gamma", () => fetchTrending(doFetch))
    if (!r.ok) return fail(502, r.error)
    cache = { at: now(), markets: r.markets }
  }
  return { status: 200, json: { ok: true, markets: pickTrending(cache.markets, underlyings), fetchedAt: cache.at } }
}

export async function handleTrendingHttp(req: IncomingMessage, res: ServerResponse, opts: PolymarketOptions) {
  const refused = guard(req, opts, { windows, prefix: "MIDBOOK_POLYMARKET", defaultLimit: 30, sameOriginGet: true })
  sendReply(req, res, refused ?? (await handleTrending(req, opts)))
}
