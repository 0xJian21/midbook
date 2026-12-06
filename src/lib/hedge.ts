import type { PerpPosition, SpotBalance } from "./hyperliquid"

export const DRIFT_ALERT_PCT = 2
export const LIQ_DISTANCE_ALERT_PCT = 25
// A spot leg and a perp short only form a hedge when the smaller notional is at least this
// share of the larger one. Below it the spot side is dust, and a drift would be meaningless.
export const MIN_LEG_RATIO = 0.01

const HOURS_PER_YEAR = 24 * 365

// 0 = hedged, positive = under-hedged, negative = over-hedged.
export function driftPct(spotNotional: number, perpShortNotional: number): number | null {
  if (spotNotional === 0) return null
  return ((spotNotional - perpShortNotional) / spotNotional) * 100
}

export function isDriftAlert(drift: number | null, thresholdPct = DRIFT_ALERT_PCT): boolean {
  return drift !== null && Math.abs(drift) > thresholdPct
}

// Signed (liq - mark) / mark, as in SPEC. Positive for a short.
export function liqDistancePct(liqPx: number | null, mark: number): number | null {
  if (liqPx === null || mark === 0) return null
  return ((liqPx - mark) / mark) * 100
}

export function isLiqAlert(dist: number | null): boolean {
  return dist !== null && Math.abs(dist) < LIQ_DISTANCE_ALERT_PCT
}

// Above this the liq price is almost certainly account-wide (portfolio margin), not for this leg.
export const LIQ_DISTANCE_ABSURD_PCT = 1000

export function isLiqDistanceAbsurd(dist: number | null): boolean {
  return dist !== null && Math.abs(dist) > LIQ_DISTANCE_ABSURD_PCT
}

// HL funding rates from metaAndAssetCtxs are per hour.
export const annualizedFundingPct = (hourlyRate: number) => hourlyRate * HOURS_PER_YEAR * 100
export const currentFundingPct = (hourlyRate: number) => hourlyRate * 100

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

export const formatUsd = (x: number) => usd.format(x)

// 2 decimals from $1 up; below $1 keep 4 significant digits.
export function formatPrice(x: number): string {
  if (x === 0 || Math.abs(x) >= 1) return usd.format(x)
  const decimals = -Math.floor(Math.log10(Math.abs(x))) + 3
  return "$" + x.toFixed(decimals)
}

const UNDERLYING: Record<string, string> = {
  UBTC: "BTC",
  UETH: "ETH",
  USOL: "SOL",
  UPUMP: "PUMP",
  UFART: "FARTCOIN",
  UBONK: "kBONK",
}

export const underlyingOf = (spotCoin: string) => UNDERLYING[spotCoin] ?? spotCoin

export const STABLECOINS = new Set(["USDC", "USDT0", "USDE", "USDH"])

// szDecimals is the market's size precision on HL (order sizes must be rounded to it).
// prevDayPx: the mark 24 hours ago (for gainers and losers); absent in older fixtures.
export type Market = { markPx: number; funding: number; szDecimals?: number; prevDayPx?: number }

export type HedgeGroup = {
  underlying: string
  spot?: SpotBalance
  perp?: PerpPosition
  // Both a spot balance and a perp short exist; only then is drift defined.
  hedged: boolean
  mark: number | null
  szDecimals?: number
  // Spot balances carry no price, so this is spot total * the perp mark of the underlying.
  spotNotional: number | null
  perpShortNotional: number
  drift: number | null
  fundingHourlyPct: number | null
  fundingAnnualPct: number | null
  // Funding received since open in USD (HL cumFunding.sinceOpen, sign flipped); null if absent.
  fundingReceivedUsd: number | null
  liqDistance: number | null
}

export function groupLegs(
  positions: PerpPosition[],
  balances: SpotBalance[],
  markets: Record<string, Market>,
): HedgeGroup[] {
  const byUnderlying = new Map<string, { spot?: SpotBalance; perp?: PerpPosition }>()
  const entry = (u: string) => {
    let e = byUnderlying.get(u)
    if (!e) byUnderlying.set(u, (e = {}))
    return e
  }
  for (const p of positions) entry(p.coin).perp = p
  for (const b of balances) {
    if (!STABLECOINS.has(b.coin) && Number(b.total) !== 0) entry(underlyingOf(b.coin)).spot = b
  }

  return [...byUnderlying].map(([underlying, { spot, perp }]) => {
    const market = markets[underlying]
    const mark = market?.markPx ?? null
    const short = perp !== undefined && Number(perp.szi) < 0
    const spotNotional = spot && mark !== null ? Number(spot.total) * mark : null
    const perpShortNotional = short ? Math.abs(Number(perp.positionValue)) : 0
    // A negative balance is a borrow (portfolio margin), not a long leg to hedge.
    const hedged =
      spot !== undefined &&
      Number(spot.total) > 0 &&
      short &&
      spotNotional !== null &&
      Math.min(spotNotional, perpShortNotional) >=
        MIN_LEG_RATIO * Math.max(spotNotional, perpShortNotional)
    const sinceOpen = perp?.cumFunding?.sinceOpen
    return {
      underlying,
      spot,
      perp,
      hedged,
      mark,
      szDecimals: market?.szDecimals,
      spotNotional,
      perpShortNotional,
      drift: hedged ? driftPct(spotNotional, perpShortNotional) : null,
      fundingHourlyPct: market ? currentFundingPct(market.funding) : null,
      fundingAnnualPct: market ? annualizedFundingPct(market.funding) : null,
      fundingReceivedUsd: sinceOpen === undefined ? null : 0 - Number(sinceOpen),
      liqDistance:
        perp && mark !== null
          ? liqDistancePct(perp.liquidationPx === null ? null : Number(perp.liquidationPx), mark)
          : null,
    }
  })
}
