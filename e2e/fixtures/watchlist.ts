import { meta } from "./portfolio"

// Two invented accounts with obvious numbers so the summed and single-address totals are unambiguous.
export const ONE = "0x1111111111111111111111111111111111111111"
export const TWO = "0x2222222222222222222222222222222222222222"

const perp = (coin: string, szi: string, positionValue: string) => ({
  type: "oneWay",
  position: {
    coin,
    szi,
    entryPx: "3000.0",
    positionValue,
    unrealizedPnl: "10.0",
    leverage: { type: "cross", value: 3 },
    liquidationPx: null,
  },
})

const account = (accountValue: string, totalMarginUsed: string, withdrawable: string, szi: string, value: string) => ({
  clearinghouseState: {
    marginSummary: { accountValue, totalMarginUsed },
    withdrawable,
    assetPositions: [perp("ETH", szi, value)],
  },
  spotClearinghouseState: { balances: [{ coin: "USDC", total: accountValue, hold: "0.0" }] },
})

export const perUser = {
  [ONE]: account("1000.00", "100.00", "50.00", "-1", "3000.00"),
  [TWO]: account("20000.00", "200.00", "70.00", "-2", "6000.00"),
}

// Type-keyed defaults for anything not overridden (the shared market data).
export const defaults = { metaAndAssetCtxs: meta }

export const totals = {
  one: { accountValue: "$1,000.00", margin: "$100.00" },
  two: { accountValue: "$20,000.00", margin: "$200.00" },
  both: { accountValue: "$21,000.00", margin: "$300.00" },
}
