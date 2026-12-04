import type { Market } from "./hedge"

// Public Hyperliquid info API. Read-only, no keys. Numbers arrive as strings.
const INFO_URL = "https://api.hyperliquid.xyz/info"

export const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/

export type PerpPosition = {
  coin: string
  szi: string
  entryPx: string | null
  positionValue: string
  unrealizedPnl: string
  // null on an aggregated position whose legs disagree.
  leverage: { type: string; value: number } | null
  liquidationPx: string | null
  // HL sign convention: positive = paid by the user, negative = received.
  cumFunding?: { sinceOpen: string }
}

export type SpotBalance = {
  coin: string
  total: string
  hold: string
}

export type Portfolio = {
  accountValue: string
  totalMarginUsed: string
  withdrawable: string
  positions: PerpPosition[]
  balances: SpotBalance[]
  markets: Record<string, Market>
  fetchedAt: number
}

type ClearinghouseState = {
  marginSummary: { accountValue: string; totalMarginUsed: string }
  withdrawable: string
  assetPositions: { position: PerpPosition }[]
}

type SpotClearinghouseState = {
  balances: SpotBalance[]
}

// [meta, ctxs]: ctxs[i] belongs to meta.universe[i]. funding is the current per-hour rate.
type MetaAndAssetCtxs = [
  { universe: { name: string; szDecimals?: number }[] },
  { markPx: string; funding: string }[],
]

async function info<T>(body: object, signal: AbortSignal): Promise<T> {
  const res = await fetch(INFO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) throw new Error(`Hyperliquid API returned HTTP ${res.status}`)
  try {
    return (await res.json()) as T
  } catch {
    throw new Error("Hyperliquid API returned an unreadable response")
  }
}

export async function fetchPortfolio(
  user: string,
  signal: AbortSignal,
): Promise<Portfolio> {
  const [perp, spot, [meta, ctxs]] = await Promise.all([
    info<ClearinghouseState>({ type: "clearinghouseState", user }, signal),
    info<SpotClearinghouseState>({ type: "spotClearinghouseState", user }, signal),
    info<MetaAndAssetCtxs>({ type: "metaAndAssetCtxs" }, signal),
  ])
  return {
    accountValue: perp.marginSummary.accountValue,
    totalMarginUsed: perp.marginSummary.totalMarginUsed,
    withdrawable: perp.withdrawable,
    positions: perp.assetPositions.map((p) => p.position),
    balances: spot.balances.filter((b) => Number(b.total) !== 0),
    markets: Object.fromEntries(
      meta.universe.map((u, i) => [
        u.name,
        { markPx: Number(ctxs[i].markPx), funding: Number(ctxs[i].funding), szDecimals: u.szDecimals },
      ]),
    ),
    fetchedAt: Date.now(),
  }
}
