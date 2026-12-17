// Spot mid prices from Hyperliquid's public info API (read-only, no keys), used for the hedge preview's basis.
import type { Market } from "./hedge"
import { underlyingOf } from "./hedge"
import { info } from "./hyperliquid"

// Hyperliquid's spot quote token (USDC) has index 0.
const QUOTE_TOKEN = 0

type SpotMetaAndCtxs = [
  { tokens: { name: string }[]; universe: { name?: string; index?: number; tokens: number[] }[] },
  { coin?: string; midPx: string | null; markPx: string | null }[],
]

// Underlying coin -> spot mid in USD (the mark when a pair has no mid). Any failure gives {}: the preview then
// shows no basis, and nothing else depends on it.
export async function fetchSpotMids(signal: AbortSignal, doFetch: typeof fetch = fetch): Promise<Record<string, number>> {
  try {
    const [meta, ctxs] = await info<SpotMetaAndCtxs>({ type: "spotMetaAndAssetCtxs" }, signal, doFetch)
    const out: Record<string, number> = {}
    meta.universe.forEach((u, i) => {
      const base = meta.tokens[u.tokens[0]]?.name
      if (base === undefined || u.tokens[1] !== QUOTE_TOKEN) return
      // ctxs is indexed by the pair's `index` (the N in "@N"), not by its position in the universe.
      const ctx = ctxs[u.index ?? i]
      if (ctx?.coin !== undefined && u.name !== undefined && ctx.coin !== u.name) return
      const px = Number(ctx?.midPx ?? ctx?.markPx)
      const coin = underlyingOf(base)
      if (Number.isFinite(px) && px > 0 && !(coin in out)) out[coin] = px
    })
    return out
  } catch {
    return {}
  }
}

// Demo has no live book: spot sits a hair under the perp mark so the basis is visible. Fixed, no randomness.
export const demoSpotMids = (markets: Record<string, Market>): Record<string, number> =>
  Object.fromEntries(Object.entries(markets).map(([coin, m]) => [coin, m.markPx * 0.999]))
