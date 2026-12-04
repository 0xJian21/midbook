export const DUSTY = "0x5555555555555555555555555555555555555555"

// One real balance (5,000 USDC) and four under $1: a stablecoin and three spot-only tokens that have a perp
// mark to price them (HYPE 0.01 = $0.30, UETH 0.00001 = $0.03, SOL 0.002 = $0.20, USDT0 0.5 = $0.50).
export const dusty = {
  clearinghouseState: { marginSummary: { accountValue: "5000.00", totalMarginUsed: "0.00" }, withdrawable: "5000.00", assetPositions: [] },
  spotClearinghouseState: {
    balances: [
      { coin: "USDC", total: "5000.0", hold: "0.0" },
      { coin: "HYPE", total: "0.01", hold: "0.0" },
      { coin: "UETH", total: "0.00001", hold: "0.0" },
      { coin: "SOL", total: "0.002", hold: "0.0" },
      { coin: "USDT0", total: "0.5", hold: "0.0" },
    ],
  },
}

export const dustMeta = {
  metaAndAssetCtxs: [
    { universe: [{ name: "HYPE" }, { name: "ETH" }, { name: "SOL" }] },
    [
      { markPx: "30.0", funding: "0.00001" },
      { markPx: "3000.0", funding: "0.00001" },
      { markPx: "100.0", funding: "0.00001" },
    ],
  ],
}
