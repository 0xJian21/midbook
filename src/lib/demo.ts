import type { Portfolio } from "./hyperliquid"

export type DataSource = "demo" | "live"
export const DATA_SOURCE_LABEL: Record<DataSource, string> = { demo: "Demo data", live: "Live" }

const perp = (coin: string, szi: string, positionValue: string, liquidationPx: string, sinceOpen: string) => ({
  coin,
  szi,
  entryPx: "1",
  positionValue,
  unrealizedPnl: "0",
  leverage: { type: "cross", value: 3 },
  liquidationPx,
  cumFunding: { sinceOpen },
})

// Invented numbers for the demo view. No real address, and nothing here comes from the API.
// HYPE is hedged (drift 0%). ETH has drifted +30% (sell 3 = $9,000, over the $500 cap, so denied).
// SOL is under-hedged by 3 (+2.91%, sell 3 = $300, inside the caps, so it can be approved) and near liquidation (+10%).
export const DEMO_PORTFOLIO: Portfolio = {
  accountValue: "100000",
  totalMarginUsed: "20000",
  withdrawable: "5000",
  positions: [
    perp("HYPE", "-1000", "50000", "90", "-12.5"),
    perp("ETH", "-7", "21000", "3900", "-8.25"),
    perp("SOL", "-100", "10000", "110", "-3.5"),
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
