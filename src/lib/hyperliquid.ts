import type { Market } from "./hedge"
import {
  buildHistory,
  collectFills,
  collectFunding,
  collectFundingNewestFirst,
  rangeStart,
  spotBaseNames,
  type History,
  type Range,
  type RawFill,
  type RawFunding,
} from "./history.ts"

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
  // Portfolio-margin accounts only: the account-wide liquidation risk (0.07 = 7%; above 0.95 is at risk). null otherwise.
  portfolioMarginRatio?: number | null
  fetchedAt: number
}

type ClearinghouseState = {
  marginSummary: { accountValue: string; totalMarginUsed: string }
  withdrawable: string
  assetPositions: { position: PerpPosition }[]
}

type SpotClearinghouseState = {
  balances: SpotBalance[]
  portfolioMarginEnabled?: boolean
  portfolioMarginRatio?: string
}

// [meta, ctxs]: ctxs[i] belongs to meta.universe[i]. funding is the current per-hour rate.
type MetaAndAssetCtxs = [
  { universe: { name: string; szDecimals?: number }[] },
  { markPx: string; funding: string; prevDayPx?: string }[],
]

export async function info<T>(body: object, signal: AbortSignal, doFetch: typeof fetch = fetch): Promise<T> {
  const res = await doFetch(INFO_URL, {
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
  doFetch: typeof fetch = fetch,
): Promise<Portfolio> {
  const [perp, spot, [meta, ctxs]] = await Promise.all([
    info<ClearinghouseState>({ type: "clearinghouseState", user }, signal, doFetch),
    info<SpotClearinghouseState>({ type: "spotClearinghouseState", user }, signal, doFetch),
    info<MetaAndAssetCtxs>({ type: "metaAndAssetCtxs" }, signal, doFetch),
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
        {
          markPx: Number(ctxs[i].markPx),
          funding: Number(ctxs[i].funding),
          szDecimals: u.szDecimals,
          ...(Number(ctxs[i].prevDayPx) > 0 ? { prevDayPx: Number(ctxs[i].prevDayPx) } : {}),
        },
      ]),
    ),
    portfolioMarginRatio: spot.portfolioMarginEnabled && Number.isFinite(Number(spot.portfolioMarginRatio)) ? Number(spot.portfolioMarginRatio) : null,
    fetchedAt: Date.now(),
  }
}

// One coin's current mid from the public allMids endpoint (the Plugins page "Test" for Hyperliquid).
// One perp market's mark, hourly funding and size precision, from metaAndAssetCtxs. null when HL has no such market.
export async function fetchMarket(coin: string, signal: AbortSignal, doFetch: typeof fetch = fetch): Promise<Market | null> {
  const [meta, ctxs] = await info<MetaAndAssetCtxs>({ type: "metaAndAssetCtxs" }, signal, doFetch)
  const i = meta.universe.findIndex((u) => u.name === coin)
  const c = ctxs[i]
  if (i < 0 || !c) return null
  const markPx = Number(c.markPx)
  return Number.isFinite(markPx) && markPx > 0 ? { markPx, funding: Number(c.funding), szDecimals: meta.universe[i].szDecimals } : null
}

export async function fetchMid(coin: string, signal: AbortSignal): Promise<number> {
  const mids = await info<Record<string, string>>({ type: "allMids" }, signal)
  const mid = Number(mids?.[coin])
  if (!mids?.[coin] || !Number.isFinite(mid)) throw new Error(`Hyperliquid returned no ${coin} mid`)
  return mid
}

type SpotMeta = Parameters<typeof spotBaseNames>[0]

// Funding and fees for the selected range (7D, 30D or All = the last 365 days).
//  - 7D / 30D: userFunding and userFillsByTime from the range's first day, paged with no cap, so they are
//    complete.
//  - All: the 30D window first, complete, then older data backwards from it (funding in 32-day windows,
//    fills in 30-day windows) until the range start or the page cap. Whatever is lost is always the OLD end,
//    and All never starts later than 30D.
// userFills is never used: it only has the 2000 most recent fills.
// spotMeta is only fetched when a fill is on a spot market, to name the base token of "@N" coins.
export async function fetchHistory(
  user: string,
  signal: AbortSignal,
  range: Range = "All",
  now = Date.now(),
): Promise<History> {
  const start = rangeStart(range, now)
  const start30 = rangeStart("30D", now)
  const fundingPage = (startTime: number, endTime?: number) =>
    info<RawFunding[]>({ type: "userFunding", user, startTime, ...(endTime === undefined ? {} : { endTime }) }, signal)
  const fillsPage = (startTime: number, endTime?: number) =>
    info<RawFill[]>({ type: "userFillsByTime", user, startTime, ...(endTime === undefined ? {} : { endTime }) }, signal)
  const collectFundingFor = async () => {
    if (range !== "All") return collectFunding(fundingPage, start, Infinity)
    const recent = await collectFunding(fundingPage, start30, Infinity)
    const older = await collectFundingNewestFirst(fundingPage, start30 - 1, start, undefined, undefined, start30 - 1)
    return { entries: [...recent.entries, ...older.entries], capped: older.capped }
  }
  // Started with the paging, not after it. Awaited only when a fill is a spot fill, so a failure still only matters then.
  const spotMeta = info<SpotMeta>({ type: "spotMeta" }, signal)
  spotMeta.catch(() => {})
  const [funding, fills] = await Promise.all([collectFundingFor(), collectFills(fillsPage, start, range === "All" ? start30 : start, undefined, undefined, now)])
  const hasSpot = fills.fills.some((f) => f.coin.startsWith("@") || f.coin.includes("/"))
  const spotBase = hasSpot ? spotBaseNames(await spotMeta) : {}
  return buildHistory(
    {
      funding: funding.entries.map((e) => ({ time: e.time, coin: e.delta.coin, usdc: e.delta.usdc })),
      fills: fills.fills,
      fundingCapped: funding.capped,
      fillsCapped: fills.capped,
      fillsLimit: fills.limit,
      spotBase,
    },
    now,
    range,
  )
}
