import { STABLECOINS, underlyingOf, type Market } from "./hedge"
import type { SpotBalance } from "./hyperliquid"

// Spot balances worth less than this many dollars sit behind "Show small balances". Totals still include them.
export const SMALL_USD = 1

// USD value of a spot balance: stablecoins are their own total, anything else is total times the perp mark of
// the coin (or of its underlying, UETH -> ETH). null when there is no price: that is not zero.
export function balanceUsd(b: SpotBalance, markets: Record<string, Market>): number | null {
  const total = Number(b.total)
  if (STABLECOINS.has(b.coin)) return total
  const mark = (markets[b.coin] ?? markets[underlyingOf(b.coin)])?.markPx
  return mark === undefined ? null : total * mark
}

// Only a value that is known and under $1 counts as small: an unpriced balance is never hidden.
export function isSmallBalance(b: SpotBalance, markets: Record<string, Market>): boolean {
  const usd = balanceUsd(b, markets)
  return usd !== null && Math.abs(usd) < SMALL_USD
}
