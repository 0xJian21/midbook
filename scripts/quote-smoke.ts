// Opt-in live smoke test. Not part of CI or `pnpm test`. Run: pnpm quote:smoke
// One real QuoterV2 eth_call: 1 WETH -> USDC, Uniswap v3 0.05% pool, Ethereum mainnet.
// Keyless public RPC (or MIDBOOK_ETH_RPC_URL). Read-only; nothing is signed or sent.
import { getQuote } from "../server/quote/quote.ts"

const r = await getQuote("ETH", "1", { fetch, rpcUrl: process.env.MIDBOOK_ETH_RPC_URL || undefined })
if (!r.ok) {
  console.error(`quote failed: ${r.error}`)
  process.exit(1)
}
const q = r.quote
console.log(`${q.amountIn} WETH -> ${q.amountOutUsdc} USDC (${q.pool}) via ${q.source} on ${q.chain} at ${q.quotedAt}`)
