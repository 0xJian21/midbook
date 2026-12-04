// Test helper: portfolios built on the invented demo numbers (no real address, nothing from the API).
// SOL: under-hedged +2.91%, sell 3 = $300 (inside the caps), liq +10%. ETH: drift +30%, sell 3 = $9,000 (denied).
import { DEMO_PORTFOLIO } from "../../src/lib/demo.ts"
import type { Portfolio } from "../../src/lib/hyperliquid.ts"

export const ADDRESS = "0x" + "ab".repeat(20)

export const demoPortfolio = (): Portfolio => structuredClone(DEMO_PORTFOLIO)

// Changes one market's hourly funding rate.
export const withFunding = (p: Portfolio, coin: string, funding: number): Portfolio => ({
  ...p,
  markets: { ...p.markets, [coin]: { ...p.markets[coin], funding } },
})
