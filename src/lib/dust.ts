import { STABLECOINS, underlyingOf, type HedgeGroup, type Market } from "./hedge"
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

// Unpriced and zero-value balances are small too: they are dust nobody can act on.
export function isSmallBalance(b: SpotBalance, markets: Record<string, Market>): boolean {
  const usd = balanceUsd(b, markets)
  return usd === null || Math.abs(usd) < SMALL_USD
}

// Ungrouped legs: a spot leg by its balance, a perp leg by its notional. Same rule as the Positions list.
export const isSmallPerp = (p: { positionValue: string }) => Math.abs(Number(p.positionValue)) < SMALL_USD
export const smallUngrouped = (groups: HedgeGroup[], markets: Record<string, Market>): string[] =>
  groups
    .filter((g) => (g.spot && isSmallBalance(g.spot, markets)) || (g.perp && isSmallPerp(g.perp)))
    .map((g) => g.underlying)
