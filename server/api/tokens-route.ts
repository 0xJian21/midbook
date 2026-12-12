// GET /api/tokens/trending (v4 Track 2): CoinGecko trending tokens with prices and sparklines, cached for 5 minutes.
// Keyless and read-only. Guards like the Polymarket route: the explain origin allowlist (a same-origin browser GET
// passes) and a per-IP limit (MIDBOOK_TOKENS_RATE_LIMIT, default 30, per MIDBOOK_TOKENS_RATE_WINDOW_MS, default 60 s).
import type { IncomingMessage, ServerResponse } from "node:http"
import type { TrendingToken } from "../../src/lib/signals/types.ts"
import type { RateWindows } from "../explain-guard.ts"
import { inflight } from "../inflight.ts"
import { fetchTrendingTokens } from "../tokens/coingecko.ts"
import { fail, sendReply, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>
export type TokensOptions = { env: Env; fetch: typeof globalThis.fetch; offline?: boolean; now?: () => number }

const TTL_MS = 5 * 60_000
const windows: RateWindows = new Map()
let cache: { at: number; tokens: TrendingToken[] } | null = null
const pending = new Map<string, ReturnType<typeof fetchTrendingTokens>>()
export const resetTokensForTests = () => {
  windows.clear()
  cache = null
}

export async function handleTokens(req: { method?: string }, { fetch: doFetch, offline = false, now = Date.now }: TokensOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  if (offline) return fail(502, "upstream_failed")
  if (!cache || now() - cache.at >= TTL_MS) {
    const r = await inflight(pending, "trending", () => fetchTrendingTokens(doFetch))
    if (!r.ok) return cache ? { status: 200, json: { ok: true, tokens: cache.tokens, fetchedAt: cache.at } } : fail(502, r.error)
    cache = { at: now(), tokens: r.tokens }
  }
  return { status: 200, json: { ok: true, tokens: cache.tokens, fetchedAt: cache.at } }
}

export async function handleTokensHttp(req: IncomingMessage, res: ServerResponse, opts: TokensOptions) {
  const refused = guard(req, { env: opts.env, now: opts.now }, { windows, prefix: "MIDBOOK_TOKENS", defaultLimit: 30, sameOriginGet: true })
  sendReply(req, res, refused ?? (await handleTokens(req, opts)))
}
