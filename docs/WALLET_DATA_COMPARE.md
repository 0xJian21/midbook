# Wallet data APIs: one wallet's full multi-chain holdings

Goal: show a wallet's holdings on every chain, including DeFi positions, next to its Hyperliquid book.
No keys are added for this comparison.

**Source note.** Written from each provider's public documentation and pricing as known by mid-2026; it was not
re-checked live tonight (no keys, and several pricing pages refuse automated reads). Check the free-tier numbers
on each pricing page before choosing.

## What Midbook uses now

| Data | Source | Key | Notes |
|---|---|---|---|
| Hyperliquid perps, spot, funding, fills | `api.hyperliquid.xyz/info` | none | Live, fast (≈0.2 s a call); Net PnL pages fills (2,000 a call), ≈14 s cold for a busy wallet, cached an hour |
| Uniswap v3 LPs, Aave rates | Ethereum `eth_call` via public RPC | none | `server/defi/defi.ts`; Ethereum mainnet only |
| Polymarket positions | Polymarket data API | none | Read-only |
| ENS | Ethereum RPC | none | Names and avatars |

So today: Hyperliquid, plus Ethereum LP and Polymarket reads. Nothing for token balances on other chains.

## Candidates

| API | Free tier (approx.) | Chains | DeFi positions | Latency (typical) | Fit |
|---|---|---|---|---|---|
| **Zerion API** | Developer plan with a free monthly request allowance | ~40+ EVM chains plus Solana | Yes: protocol positions (LP, lending, staking) with USD values, per wallet in one call | Fast, one call for a whole portfolio | Closest to "whole portfolio in one call" |
| **Alchemy Portfolio / Data APIs** | Free compute-unit allowance | Many EVM chains, Solana | Token balances and NFTs; no protocol-level DeFi positions | Fast | Good balances, would still need our own DeFi reads |
| **Moralis Wallet API** | Free plan with compute units | Major EVM chains, Solana | DeFi positions endpoint for supported protocols | Fast | Broad, but more calls per wallet |
| **Covalent / GoldRush** | Free tier with credits | 100+ chains (widest) | Balances everywhere; DeFi coverage thinner | Medium | Widest chain list, less DeFi detail |
| **DeBank Cloud (OpenAPI)** | Paid units, no real free tier | Most EVM chains | Deepest DeFi protocol coverage | Fast | Best DeFi data, but costs from the first call |

## Recommendation

**Zerion API.** One call returns a wallet's tokens and DeFi positions with USD values across the chains our users
hold, which maps directly onto Portfolio's Breakdown and Top holdings, and it has a free developer allowance to
start. Keep Hyperliquid on its own keyless API (none of these cover HL perps the way the info API does).
If DeFi depth matters more than cost later, DeBank Cloud is the upgrade.

Next step (needs your OK, since it adds a key): a server-side `ZERION_API_KEY`, never a `VITE_` name, read in a
new `/api/wallet/holdings` route with the same origin guard and rate limit as `/api/defi/lp`.
