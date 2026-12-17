// Browser side of GET /api/market/reference: the CoinGecko USD price of one coin for the hedge preview. Untrusted data.
import { useEffect, useState } from "react"

// The coins the server will price (it is the authority); anything else shows no row.
export const CG_COINS = ["BTC", "ETH", "SOL", "HYPE", "PUMP"]
const REFRESH_MS = 60_000
// Demo makes no network call: fixed prices that sit close to the demo book's marks.
const DEMO_REF: Record<string, number> = { HYPE: 50.02, ETH: 3001, SOL: 100.05 }

export type CgRef = { status: "loading" } | { status: "error" } | { status: "ok"; price: number; stale: boolean }

export async function fetchCgRef(coin: string, signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<CgRef> {
  try {
    const res = await doFetch(`/api/market/reference?coins=${coin}`, { signal })
    const body = (await res.json()) as { ok?: boolean; prices?: { coin?: unknown; cgPriceUsd?: unknown; stale?: unknown }[] }
    const row = res.ok && body.ok && Array.isArray(body.prices) ? body.prices.find((p) => p.coin === coin) : undefined
    return row && typeof row.cgPriceUsd === "number" && Number.isFinite(row.cgPriceUsd) && row.cgPriceUsd > 0 ? { status: "ok", price: row.cgPriceUsd, stale: row.stale === true } : { status: "error" }
  } catch {
    return { status: "error" }
  }
}

// Asks at most once a minute while the preview is open.
export function useCgRef(coin: string, demo: boolean): CgRef {
  const [ref, setRef] = useState<CgRef & { coin?: string }>({ status: "loading" })
  useEffect(() => {
    if (demo || !CG_COINS.includes(coin)) return
    const ctrl = new AbortController()
    const load = () => void fetchCgRef(coin, ctrl.signal).then((r) => !ctrl.signal.aborted && setRef({ ...r, coin }))
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      ctrl.abort()
      clearInterval(timer)
    }
  }, [coin, demo])
  if (demo) return coin in DEMO_REF ? { status: "ok", price: DEMO_REF[coin], stale: false } : { status: "error" }
  return ref.coin === coin ? ref : { status: "loading" }
}
