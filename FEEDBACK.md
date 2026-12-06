# Uniswap developer feedback (Build with Uniswap)

From building Midbook's Uniswap v3 reads during ETHGlobal Agentic Markets (Dec 2026). Midbook reads a wallet's v3 LP
positions on Ethereum and a v3 spot quote, keyless, with plain `eth_call`s (viem for ABI encoding), and hedges the
LP's delta with a Hyperliquid perp short. Nothing here swaps.

## What worked

- **The contracts are the API.** `NonfungiblePositionManager.balanceOf` → `tokenOfOwnerByIndex` → `positions`, then
  `Factory.getPool` and `pool.slot0`, gave everything for range, liquidity and price with no key and no indexer
  (`server/defi/defi.ts:85-165`). Batched through Multicall3 it is three round trips for up to 12 positions.
- **QuoterV2 is easy to use read-only.** One `quoteExactInputSingle` `eth_call` returns the amount out; the struct
  argument and the revert-free v2 interface made it a 90-line module (`server/quote/quote.ts`).
- **The math is well documented.** Amounts from liquidity and sqrt prices (`amountsOf`, `defi.ts:79-83`) followed the
  whitepaper formulas directly, and matched the Uniswap app to the cent on the positions we checked.

## Pain points

- **Uncollected fees need a trick.** The only exact way we found is a static `collect(tokenId, owner, max, max)` called
  *as the owner* (`defi.ts:124-130`). It cannot go through Multicall3 (msg.sender would be the multicall), so it is one
  RPC call per position. A view function for owed fees (including the growth since the last poke) would remove this.
- **Enumerating positions is O(n) calls.** `tokenOfOwnerByIndex` per id, then `positions` per id. Wallets with many
  closed positions cost many calls for nothing; we read the newest 200 and keep 12 with liquidity. A "positions of
  owner with liquidity > 0" view or an official lightweight index would help agents.
- **Price orientation is easy to get wrong.** `slot0` price is token1 per token0 in raw units; for USDC/WETH that is a
  tiny number that has to be inverted and decimal-shifted before it is "ETH in USD" (`src/lib/lp.ts:66-111`). A
  helper in the SDK that returns "quote per base" with decimals applied would save every integrator this bug.
- **v3 and v4 are separate worlds for reads.** v4 positions live in a different manager with a different shape, so an
  agent that wants "all my Uniswap LPs" has to implement both. We only did v3.

## Docs gaps

- The static-`collect` approach for owed fees is folklore (forum posts, other people's code), not in the docs.
- The subgraph route now needs a Graph API key; the docs could say plainly which reads need no key at all and show
  the `eth_call` path as a first-class option for agents.
- A single page listing every deployment address per chain (NPM, Factory, QuoterV2, Multicall) for v3 and v4, with
  testnets, would have saved time.

## Where it is in the code

- LP reads: `server/defi/defi.ts:85-165` (`readLpPositions`), served at `/api/defi/lp` (`server/api/eth-read-route.ts`).
- Delta, range and IL: `src/lib/lp.ts:49-122` (`orient`, `ilVsHodl`), shown in `src/LpPage.tsx:166-214` (the dollar
  explainer) and `src/LpPage.tsx:289-414` (the hedge and its testnet perp intent).
- Spot quote: `server/quote/quote.ts` (QuoterV2, WETH/USDC 0.05%).
