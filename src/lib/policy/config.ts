export type PolicyConfig = {
  maxOrderUsd: number
  maxDayUsd: number
  // Compared exactly: no trimming, case folding or unicode normalisation.
  venues: readonly string[]
  markets: readonly string[]
  tools: readonly string[]
}

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  maxOrderUsd: 500,
  maxDayUsd: 2000,
  venues: ["hyperliquid"],
  markets: ["HYPE", "BTC", "ETH", "SOL", "PUMP", "FARTCOIN", "kBONK"],
  // Read, explain and draft only. Nothing that executes, withdraws or transfers.
  tools: [
    "get_portfolio",
    "get_positions",
    "get_hedge_groups",
    "get_funding",
    "explain_group",
    "draft_hedge_fix",
  ],
}
