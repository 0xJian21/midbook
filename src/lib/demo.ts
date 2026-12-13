import { addDays, dayStart, type FeeEvent, type FundingEvent, type History } from "./history.ts"
import type { Portfolio } from "./hyperliquid"

export type DataSource = "demo" | "live"
export const DATA_SOURCE_LABEL: Record<DataSource, string> = { demo: "Demo data", live: "Live" }

const perp = (
  coin: string,
  szi: string,
  entryPx: string,
  unrealizedPnl: string,
  positionValue: string,
  liquidationPx: string,
  sinceOpen: string,
) => ({
  coin,
  szi,
  entryPx,
  positionValue,
  unrealizedPnl,
  leverage: { type: "cross", value: 3 },
  liquidationPx,
  cumFunding: { sinceOpen },
})

// Invented numbers for the demo view. No real address, and nothing here comes from the API.
// Entry prices sit near the marks below; uPnL = (mark - entry) * szi: HYPE -$500, ETH +$700, SOL +$200.
// HYPE is hedged (drift 0%). ETH has drifted +30% (sell 3 = $9,000, over the $500 cap, so denied).
// SOL is under-hedged by 3 (+2.91%, sell 3 = $300, inside the caps, so it can be approved) and near liquidation (+10%).
export const DEMO_PORTFOLIO: Portfolio = {
  accountValue: "100000",
  totalMarginUsed: "20000",
  withdrawable: "5000",
  positions: [
    perp("HYPE", "-1000", "49.5", "-500", "50000", "90", "-12.5"),
    perp("ETH", "-7", "3100", "700", "21000", "3900", "-8.25"),
    perp("SOL", "-100", "102", "200", "10000", "110", "-3.5"),
  ],
  balances: [
    { coin: "HYPE", total: "1000", hold: "0" },
    { coin: "UETH", total: "10", hold: "0" },
    { coin: "USOL", total: "103", hold: "0" },
  ],
  markets: {
    HYPE: { markPx: 50, funding: 0.00001 },
    ETH: { markPx: 3000, funding: 0.00001 },
    SOL: { markPx: 100, funding: 0.00001 },
  },
  fetchedAt: 0,
}

// Invented 90-day funding and fee history for the demo view, ending today. Deterministic: a fixed formula
// of the day index, no randomness, so the same days always give the same figures.
export function demoHistory(now = Date.now()): History {
  const today = dayStart(now)
  const funding: FundingEvent[] = []
  const fees: FeeEvent[] = []
  const coins = [
    { coin: "HYPE", base: 2.4 },
    { coin: "ETH", base: 1.1 },
    { coin: "SOL", base: 0.6 },
  ]
  for (let i = 0; i < 90; i++) {
    const day = addDays(today, i - 89)
    const time = day + 12 * 3600 * 1000
    coins.forEach(({ coin, base }, k) => {
      const usd = base * (1 + 0.9 * Math.sin(i * 0.45 + k * 2)) - (i % 11 === 0 ? 3 * base : 0)
      funding.push({ time, coin, usd: Math.round(usd * 100) / 100 })
    })
    if (i % 6 === 0) fees.push({ time, coin: coins[i % 3].coin, usd: 1.8 + (i % 4) * 0.7 })
  }
  return {
    range: "All",
    funding,
    fees,
    otherTokenFees: false,
    windowStart: addDays(today, -89),
    firstDay: addDays(today, -89),
    lastDay: today,
    truncated: { fills: false, funding: false },
    fetchedAt: now,
  }
}
