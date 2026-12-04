// Invented numbers, made-up address. ETH mark 3000. Spot 0.1 ETH vs perp short 0.07 ETH:
// drift +30%, fix = sell 0.03 ETH = $90, inside the $500 per-order cap.
export const SMALL_ADDRESS = "0x3333333333333333333333333333333333333333"

export const smallClearinghouse = {
  marginSummary: { accountValue: "5000.00", totalMarginUsed: "100.00" },
  withdrawable: "1000.00",
  assetPositions: [
    {
      type: "oneWay",
      position: {
        coin: "ETH",
        szi: "-0.07",
        entryPx: "2900.0",
        positionValue: "210.0",
        unrealizedPnl: "0.0",
        leverage: { type: "cross", value: 3 },
        liquidationPx: null,
      },
    },
  ],
}

export const smallSpot = { balances: [{ coin: "UETH", total: "0.1", hold: "0.0" }] }

export const smallMeta = [
  { universe: [{ name: "ETH", szDecimals: 4 }] },
  [{ markPx: "3000.0", funding: "0.00001" }],
]
