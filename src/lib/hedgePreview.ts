// Hedge preview for a spot position paired with a perp. Pure and read-only: it sizes a short and shows what it
// would do to delta, coverage and carry. It never places or stages anything.
import { annualizedFundingPct, isLiqAlert, type Market } from "./hedge"
import type { Item } from "./portfolioModel"

export const COVERAGE_MAX = 150
export const COVERAGE_PRESETS = [50, 75, 100]
const THIN_USD = 100
// Spot and perp of one asset never sit this far apart: beyond it the spot price is wrong, not the basis.
const MAX_REAL_BASIS_BPS = 2_000

export const clampCoverage = (v: number) => (Number.isFinite(v) ? Math.min(COVERAGE_MAX, Math.max(0, Math.round(v))) : 100)

export type HedgePreview = {
  // The spot price used: the spot mid when known, else the position's mark.
  spotPx: number | null
  spotPxSource: "spot-mid" | "mark"
  perpMarkPx: number
  // Perp minus spot. Positive = perp trades above spot. Null without a spot mid, or across two assets.
  basisUsd: number | null
  basisBps: number | null
  basisPct: number | null
  // True when the two prices disagree so much the basis cannot be real. The basis figures above are then null.
  basisMismatch: boolean
  fundingHourlyPct: number
  fundingAprPct: number
  // Whether the hedge side (short on a short perp, long on a long perp) is paid the funding rate.
  hedgeSideReceives: boolean
  spotDeltaUsd: number
  targetShortUsd: number
  // Zero when the perp is long: a long can only add exposure, so nothing is proposed.
  addShortUsd: number
  // Rounded down to the market's size precision, so the order never exceeds the target.
  addShortCoins: number
  // Net delta before the proposed short, and after it.
  netDeltaNowUsd: number
  resultingNetDeltaUsd: number
  // |net delta| as a share of the spot value, before and after. Null without a spot value.
  driftNowPct: number | null
  driftAfterPct: number | null
  coverageNowPct: number | null
  coverageAfterPct: number | null
  carryPerDayUsd: number
  carryPerYearUsd: number
  crossAsset: boolean
  addsExposure: boolean
}

// Share of the spot value offset by a short perp. A long perp offsets nothing. Null without a spot value.
export function coverageOf(spot: Item, perp: Item): number | null {
  const s = spot.valueUsd ?? 0
  if (s <= 0) return null
  return perp.side === "short" ? ((perp.valueUsd ?? 0) / s) * 100 : 0
}

// Rounds down; the epsilon keeps 0.3 / 0.1 style float noise from losing a whole step.
const floorTo = (x: number, decimals: number) => {
  const f = 10 ** decimals
  return Math.floor(x * f + 1e-9) / f
}

export function hedgePreview(input: { spot: Item; perp: Item; market: Market; spotMid: number | null; coveragePct?: number }): HedgePreview {
  const { spot, perp, market, spotMid } = input
  const coverage = clampCoverage(input.coveragePct ?? 100)
  const perpMarkPx = market.markPx
  const crossAsset = spot.coin !== perp.coin
  const addsExposure = perp.side === "long"
  const spotPxSource = spotMid === null ? "mark" : "spot-mid"
  const spotPx = spotMid ?? (spot.valueUsd !== null && spot.size > 0 ? spot.valueUsd / spot.size : null)
  const rawBasisUsd = spotMid !== null && !crossAsset ? perpMarkPx - spotMid : null
  const rawBasisBps = rawBasisUsd === null ? null : (rawBasisUsd / spotMid!) * 10_000
  const basisMismatch = rawBasisBps !== null && Math.abs(rawBasisBps) > MAX_REAL_BASIS_BPS
  const basisUsd = basisMismatch ? null : rawBasisUsd
  const basisBps = basisMismatch ? null : rawBasisBps

  const spotDeltaUsd = spot.valueUsd ?? 0
  const perpUsd = perp.valueUsd ?? 0
  const existingShortUsd = addsExposure ? 0 : perpUsd
  const targetShortUsd = (spotDeltaUsd * coverage) / 100
  const addShortUsd = addsExposure ? 0 : Math.max(0, targetShortUsd - existingShortUsd)
  const addShortCoins = floorTo(addShortUsd / perpMarkPx, market.szDecimals ?? 0)

  // Carry on the position the pair would hold: shorts earn positive funding, a long pays it.
  const netDeltaNowUsd = spotDeltaUsd + (addsExposure ? perpUsd : -perpUsd)
  const resultingNetDeltaUsd = netDeltaNowUsd - addShortUsd
  const driftOf = (net: number) => (spotDeltaUsd > 0 ? (Math.abs(net) / spotDeltaUsd) * 100 : null)
  const carryPerYearUsd = (addsExposure ? -perpUsd : existingShortUsd + addShortUsd) * (annualizedFundingPct(market.funding) / 100)
  return {
    spotPx,
    spotPxSource,
    perpMarkPx,
    basisUsd,
    basisBps,
    basisPct: basisBps === null ? null : basisBps / 100,
    basisMismatch,
    fundingHourlyPct: market.funding * 100,
    fundingAprPct: annualizedFundingPct(market.funding),
    hedgeSideReceives: addsExposure ? market.funding < 0 : market.funding > 0,
    spotDeltaUsd,
    targetShortUsd,
    addShortUsd,
    addShortCoins,
    netDeltaNowUsd,
    resultingNetDeltaUsd,
    driftNowPct: driftOf(netDeltaNowUsd),
    driftAfterPct: driftOf(resultingNetDeltaUsd),
    coverageNowPct: coverageOf(spot, perp),
    coverageAfterPct: spotDeltaUsd > 0 ? ((existingShortUsd + addShortUsd) / spotDeltaUsd) * 100 : null,
    carryPerDayUsd: carryPerYearUsd / 365,
    carryPerYearUsd,
    crossAsset,
    addsExposure,
  }
}

// Notes shown next to a preview. They never block it.
export function hedgeWarnings(p: HedgePreview, x: { spot: Item; perp: Item; coveragePct: number; liqDistancePct: number | null }): string[] {
  const out: string[] = []
  if (p.crossAsset) out.push(`Proxy hedge: ${x.spot.coin} spot hedged with ${x.perp.coin} perp. Prices can diverge.`)
  if (p.addsExposure) out.push("This perp is long, so it adds to your exposure instead of hedging it.")
  if ((x.spot.valueUsd ?? 0) < THIN_USD || (x.perp.valueUsd ?? 0) < THIN_USD) out.push("Small size: fills and funding may be noisy.")
  if (x.coveragePct > 100) out.push("Over-hedged: net short exposure.")
  if (isLiqAlert(x.liqDistancePct)) out.push(`The ${x.perp.coin} perp is ${x.liqDistancePct!.toFixed(1)}% from liquidation.`)
  return out
}

// Cross-check of the Hyperliquid prices against a CoinGecko reference price.
export const CG_CHECK_BPS = 100

export type CgCheck = { spotBps: number | null; perpBps: number | null; checkPrice: boolean }

const bpsVs = (px: number | null, ref: number) => (px === null || !(ref > 0) ? null : ((px - ref) / ref) * 10_000)

// Gaps are Hyperliquid minus CoinGecko, in bps of the CoinGecko price. Null without a usable price on either side.
// "Check price" is raised when the spot gap is wider than CG_CHECK_BPS.
export function cgCheck(p: Pick<HedgePreview, "spotPx" | "perpMarkPx">, cgPx: number | null): CgCheck {
  const ref = cgPx !== null && Number.isFinite(cgPx) ? cgPx : 0
  const spotBps = bpsVs(p.spotPx, ref)
  return { spotBps, perpBps: bpsVs(p.perpMarkPx, ref), checkPrice: spotBps !== null && Math.abs(spotBps) > CG_CHECK_BPS }
}
