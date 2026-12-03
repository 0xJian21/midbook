export const ADDRESS = "0x1111111111111111111111111111111111111111"

export const clearinghouse = {
  marginSummary: { accountValue: "12345.67", totalMarginUsed: "1500.00" },
  withdrawable: "8000.50",
  assetPositions: [
    {
      type: "oneWay",
      position: {
        coin: "HYPE",
        szi: "-100.5",
        entryPx: "30.0",
        positionValue: "3015.00",
        unrealizedPnl: "-25.25",
        leverage: { type: "cross", value: 3 },
        liquidationPx: null,
      },
    },
    {
      type: "oneWay",
      position: {
        coin: "ETH",
        szi: "-1.5",
        entryPx: "3000.0",
        positionValue: "4500.00",
        unrealizedPnl: "40.10",
        leverage: { type: "isolated", value: 5 },
        liquidationPx: "3600.5",
      },
    },
  ],
}

export const spot = {
  balances: [
    { coin: "USDC", total: "5000.0", hold: "0.0" },
    { coin: "HYPE", total: "100.5", hold: "10.0" },
    { coin: "DUST", total: "0.0", hold: "0.0" },
  ],
}

export const emptyClearinghouse = {
  marginSummary: { accountValue: "0.0", totalMarginUsed: "0.0" },
  withdrawable: "0.0",
  assetPositions: [],
}

export const emptySpot = { balances: [] }

export const meta = [
  { universe: [{ name: "HYPE" }, { name: "ETH" }] },
  [
    { markPx: "30.0", funding: "0.0000125" },
    { markPx: "3000.0", funding: "0.00001" },
  ],
]
