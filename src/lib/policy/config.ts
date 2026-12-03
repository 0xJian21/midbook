export type PolicyConfig = {
  maxOrderUsd: number
  maxDayUsd: number
  // Compared exactly: no trimming, case folding or unicode normalisation.
  venues: readonly string[]
  markets: readonly string[]
}

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  maxOrderUsd: 500,
  maxDayUsd: 2000,
  venues: ["hyperliquid"],
  markets: ["HYPE", "BTC", "ETH", "SOL", "PUMP", "FARTCOIN", "kBONK"],
}
