// Invented numbers, made-up address. Marks: HYPE 60, ETH 3000, SOL 150, MEME 0.0000123, BTC 90000, DOGE 0.2.
export const ADDRESS = "0x2222222222222222222222222222222222222222"

const perp = (coin: string, szi: string, entryPx: string, positionValue: string, rest = {}) => ({
  type: "oneWay",
  position: {
    coin,
    szi,
    entryPx,
    positionValue,
    unrealizedPnl: "0.0",
    leverage: { type: "cross", value: 3 },
    liquidationPx: null,
    ...rest,
  },
})

export const clearinghouse = {
  marginSummary: { accountValue: "98765.43", totalMarginUsed: "11111.11" },
  withdrawable: "2222.22",
  assetPositions: [
    // Hedged: spot 1000 * 60 = 60000 = perp 60000. Liq 90 is +50% from mark. Received 12.5.
    perp("HYPE", "-1000.0", "58.0", "60000.0", {
      liquidationPx: "90.0",
      cumFunding: { allTime: "-20.0", sinceOpen: "-12.5", sinceChange: "-12.5" },
    }),
    // Drifted: UETH spot 10 * 3000 = 30000 vs perp 21000. Liq 3300 is +10% from mark. Paid 3.2.
    perp("ETH", "-7.0", "2900.0", "21000.0", {
      liquidationPx: "3300.0",
      cumFunding: { allTime: "3.2", sinceOpen: "3.2", sinceChange: "3.2" },
    }),
    // No liq price and no cumFunding: both show a dash.
    perp("SOL", "-100.0", "140.0", "15000.0"),
    // Tiny price: spot 1,000,000 * 0.0000123 = 12.30 vs perp 6.15. Liq 0.0000184.
    perp("MEME", "-500000.0", "0.00001", "6.15", { liquidationPx: "0.0000184" }),
    // Absurd liq distance: liq 4.0 is 20x the mark 0.2, +1900%. Spot 1000 * 0.2 = 200 = perp 200.
    perp("DOGE", "-1000.0", "0.2", "200.0", { liquidationPx: "4.0" }),
  ],
}

export const spot = {
  balances: [
    { coin: "USDC", total: "5000.0", hold: "0.0" },
    { coin: "HYPE", total: "1000.0", hold: "0.0" },
    { coin: "UETH", total: "10.0", hold: "0.0" },
    { coin: "SOL", total: "100.0", hold: "0.0" },
    { coin: "MEME", total: "1000000.0", hold: "0.0" },
    { coin: "DOGE", total: "1000.0", hold: "0.0" },
    // No BTC perp: ungrouped.
    { coin: "UBTC", total: "0.5", hold: "0.0" },
  ],
}

export const meta = [
  {
    universe: [{ name: "HYPE" }, { name: "ETH" }, { name: "SOL" }, { name: "MEME" }, { name: "BTC" }, { name: "DOGE" }],
  },
  [
    { markPx: "60.0", funding: "0.0000125" },
    { markPx: "3000.0", funding: "0.00001" },
    { markPx: "150.0", funding: "0.00002" },
    { markPx: "0.0000123", funding: "0.0000125" },
    { markPx: "90000.0", funding: "0.00001" },
    { markPx: "0.2", funding: "0.00001" },
  ],
]
