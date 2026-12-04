import type { Market } from "./hedge"
import {
  addDays,
  buildHistory,
  collectFunding,
  dayStart,
  HISTORY_DAYS,
  spotBaseNames,
  type History,
  type RawFill,
  type RawFunding,
} from "./history"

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
  { universe: { name: string }[] },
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
        { markPx: Number(ctxs[i].markPx), funding: Number(ctxs[i].funding) },
      ]),
    ),
    fetchedAt: Date.now(),
  }
}

type SpotMeta = Parameters<typeof spotBaseNames>[0]

// Funding (userFunding, paged) and fees (userFills, the 2000 most recent) for the last 365 days.
// spotMeta is only fetched when a fill is on a spot market, to name the base token of "@N" coins.
export async function fetchHistory(user: string, signal: AbortSignal, now = Date.now()): Promise<History> {
  const start = addDays(dayStart(now), -HISTORY_DAYS)
  const [funding, fills] = await Promise.all([
    collectFunding((startTime) => info<RawFunding[]>({ type: "userFunding", user, startTime }, signal), start),
    info<(RawFill & { coin: string })[]>({ type: "userFills", user }, signal),
  ])
  const hasSpot = fills.some((f) => f.coin.startsWith("@") || f.coin.includes("/"))
  const spotBase = hasSpot ? spotBaseNames(await info<SpotMeta>({ type: "spotMeta" }, signal)) : {}
  return buildHistory(
    {
      funding: funding.entries.map((e) => ({ time: e.time, coin: e.delta.coin, usdc: e.delta.usdc })),
      fills,
      fundingCapped: funding.capped,
      spotBase,
    },
    now,
  )
}
