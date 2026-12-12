// The spot-margin loop: supply your USDC, borrow more on Aave v3, buy ETH spot with all of it and keep it
// supplied, then short the same ETH on Hyperliquid. Delta-neutral; it earns funding plus the ETH supply rate and pays
// the USDC borrow rate. Both legs can be liquidated: the spot leg if ETH falls, the short if ETH rises.
export type AaveRates = { wethSupplyApr: number; wethLtv: number; wethLiquidationThreshold: number; usdcBorrowApr: number }

export async function fetchAaveRates(signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<AaveRates> {
  const res = await doFetch("/api/defi/aave", { signal })
  const body = (await res.json().catch(() => null)) as { ok?: boolean; rates?: AaveRates } | null
  const r = body?.rates
  if (!res.ok || !body?.ok || !r || ![r.wethSupplyApr, r.wethLtv, r.wethLiquidationThreshold, r.usdcBorrowApr].every(Number.isFinite)) {
    throw new Error("Could not read Aave rates")
  }
  return r
}

export type LoopInput = {
  equityUsd: number
  // Spot exposure over equity, e.g. 2 means borrow as much as you put in.
  leverage: number
  // Leverage on the perp short (its margin is extra capital on Hyperliquid).
  perpLeverage: number
  price: number
  fundingApr: number
  rates: AaveRates
}

// Hyperliquid's maintenance margin for ETH: half the initial margin at its 25x maximum.
export const PERP_MAINTENANCE = 0.02
// Under this health factor, or within this distance of either liquidation price, the page warns.
export const WARN_HF = 1.25
export const WARN_DISTANCE = 0.15

export function loop(i: LoopInput) {
  const spotUsd = i.equityUsd * i.leverage
  const debtUsd = spotUsd - i.equityUsd
  const eth = spotUsd / i.price
  const lt = i.rates.wethLiquidationThreshold / 100
  const healthFactor = debtUsd > 0 ? (spotUsd * lt) / debtUsd : Infinity
  const spotLiqPrice = debtUsd > 0 ? debtUsd / (eth * lt) : 0
  const perpMarginUsd = spotUsd / i.perpLeverage
  const perpLiqPrice = i.price * (1 + 1 / i.perpLeverage - PERP_MAINTENANCE)
  const capital = i.equityUsd + perpMarginUsd
  const yearly = (spotUsd * (i.rates.wethSupplyApr + i.fundingApr) - debtUsd * i.rates.usdcBorrowApr) / 100
  const netApy = capital > 0 ? (yearly / capital) * 100 : 0
  const downside = spotLiqPrice > 0 ? (i.price - spotLiqPrice) / i.price : Infinity
  const upside = (perpLiqPrice - i.price) / i.price
  const maxLeverage = 1 / (1 - i.rates.wethLtv / 100)
  return {
    spotUsd,
    debtUsd,
    eth,
    healthFactor,
    spotLiqPrice,
    perpLiqPrice,
    perpMarginUsd,
    capital,
    netApy,
    yearlyUsd: yearly,
    downside,
    upside,
    maxLeverage,
    warn: healthFactor < WARN_HF || downside < WARN_DISTANCE || upside < WARN_DISTANCE,
    overLtv: i.leverage > maxLeverage,
  }
}

export const RATES_KEY = "midbook.aave.v1"
export function cachedRates(): AaveRates | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(RATES_KEY) ?? "null") as { at: number; r: AaveRates } | null
    return c && Date.now() - c.at < 6 * 3600_000 ? c.r : undefined
  } catch {
    return undefined
  }
}

// Read when the console opens, so the margin card has rates before anyone opens LP.
export function warmAaveRates() {
  if (cachedRates()) return
  fetchAaveRates().then((r) => localStorage.setItem(RATES_KEY, JSON.stringify({ at: Date.now(), r })), () => {})
}
