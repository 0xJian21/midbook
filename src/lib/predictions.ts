// Polymarket positions held by an address, from the public data API (keyless, read-only). Polymarket holds
// positions in a proxy wallet, so a plain EOA usually has none: that is an empty list, not an error.
const POSITIONS_URL = "https://data-api.polymarket.com/v2/positions"

export type PredictionPosition = {
  id: string
  address: string
  title: string
  outcome: string
  shares: number
  avgPrice: number
  price: number
  valueUsd: number
  pnlUsd: number
  icon: string | null
  url: string | null
  endDate: string | null
}

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null)
const str = (x: unknown) => (typeof x === "string" && x.trim() ? x : null)

export function parsePredictionPositions(address: string, body: unknown): PredictionPosition[] {
  const rows = (body as { data?: unknown } | null)?.data
  if (!Array.isArray(rows)) throw new Error("Polymarket returned an unreadable positions list")
  const out: PredictionPosition[] = []
  for (const r of rows as Record<string, unknown>[]) {
    const title = str(r.title)
    const outcome = str(r.outcome)
    const shares = num(r.current_size)
    const value = num(r.current_value)
    if (!title || !outcome || shares === null || shares <= 0 || value === null || value < 0.01 || r.status === "CLOSED") continue
    const slug = str(r.event_slug)
    const icon = str(r.icon)
    out.push({
      id: `${address}:poly:${String(r.token_id ?? title)}`,
      address,
      title,
      outcome,
      shares,
      avgPrice: num(r.avg_price) ?? 0,
      price: num(r.current_price) ?? 0,
      valueUsd: value,
      pnlUsd: num(r.unrealized_pnl) ?? 0,
      icon: icon?.startsWith("https://") ? icon : null,
      url: slug && /^[\w-]+$/.test(slug) ? `https://polymarket.com/event/${slug}` : null,
      endDate: str(r.end_date),
    })
  }
  return out.sort((a, b) => b.valueUsd - a.valueUsd)
}

export async function fetchPredictionPositions(address: string, signal: AbortSignal, doFetch: typeof fetch = fetch): Promise<PredictionPosition[]> {
  const res = await doFetch(`${POSITIONS_URL}?user=${address.toLowerCase()}&limit=50&sizeThreshold=1`, { signal })
  if (!res.ok) throw new Error(`Polymarket returned HTTP ${res.status}`)
  return parsePredictionPositions(address, await res.json())
}
