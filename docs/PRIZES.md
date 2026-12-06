# Prize tracks: Uniswap, ENS, Hedera

Requirements as given by Jian from ethglobal.com (Dec 6 2026). ethglobal.com refuses automated reads, so the
quotes below are his; check the Uniswap line against the page before submitting.

## Uniswap: "Build with Uniswap"

Requirement (from the prize page): build with Uniswap, and submit developer feedback through
https://developers.uniswap.org/hackathon-feedback (the repo also carries `FEEDBACK.md`).

| What we show | Code | Demo moment |
|---|---|---|
| A wallet's Uniswap v3 LP positions read on Ethereum, keyless (`NonfungiblePositionManager`, `Factory`, `slot0`, owed fees by static `collect`) | `server/defi/defi.ts:85-165`, `/api/defi/lp` | LP and margin opens on the LP wallet |
| The LP's delta, range and IL vs HODL | `src/lib/lp.ts:49-122` | The position card (Delta, Fees, range bar) |
| The hedge in dollars (LP is long ETH; Midbook shorts that ETH on Hyperliquid; net and fees) with an animation | `src/LpPage.tsx:166-214` | The four lines and the bars |
| The perp short becomes a testnet intent, approved once | `src/LpPage.tsx:289-414` | State the perp intent |
| v3 QuoterV2 spot check on ETH intents | `server/quote/quote.ts` | An ETH intent card |
| Developer feedback | `FEEDBACK.md` | Form submission (Jian) |

README section "Uniswap integration" links the files and lines. Not built: swaps, v4, L2 pools.

## ENS: "AI Agents with ENSv2"

> "It should be obvious how ENS improves your agent's identity or discoverability, not just a cosmetic add-on. Your
> agents' names must be registered on Sepolia or Mainnet and resolve... Demo must be functional (no hard-coded
> values). Submit with a link to a working live demo, as a video alone won't qualify."

| Requirement | How Midbook meets it | Code | Demo moment |
|---|---|---|---|
| Identity, not cosmetic | Every Hedera receipt is "Signed off by" the agent's ENS name, so each intent, approval and fill is tied to a name anyone can resolve | `src/HederaReceipt.tsx`, `src/AgentChip.tsx` | The receipt on the SOL intent |
| Discoverability | The agent card is the name's text records (`description`, `url`, `hedera-topic`, `permissions`), read live and shown in Settings → Agent; a marketplace or another agent reads the same records | `server/ens/ens.ts` (`agentIdentity`), `src/SettingsModal.tsx` (`AgentCard`) | Settings → Agent |
| Registered on Sepolia and resolves | `midbook.eth` on Sepolia; the card shows the address it resolves to, read live | `/api/ens?agent=1` | Settings → Agent (address) |
| No hard-coded values | The name comes from `MIDBOOK_AGENT_ENS`; chip, receipts and card render only from the live resolve; while asking it says "Resolving", and an unresolved name says so | `src/AgentChip.tsx`, `src/SettingsModal.tsx` | — |
| Working live demo | The tunnel URL (see SUBMISSION.md) | — | — |

**Gap Jian closes:** publish the four text records (values in `docs/ENS_RECORDS.md`). Until then the card shows
"Not set on the name yet" for each. Planned: a subname per user (`alice.midbook.eth`) as their agent's ID.

## Hedera: "Smartest DeFi Agent"

> "An AI agent that decides on and executes at least one DeFi action on Hedera testnet or mainnet, such as a trade,
> order, deposit, repayment or vote." The HCS audit trail counts only as a bonus.

**Status: not met, and not faked.** Midbook's agent decides and executes on Hyperliquid testnet; on Hedera it writes
the audit trail (HCS topic `0.0.11719294`: intent, approval, fill, with Verify against the mirror node). That is the
bonus, not the DeFi action.

What it would take (estimated 3 to 5 hours, so not tonight):

1. **A rule change from Jian.** The project rule is "Hedera testnet only, never transfer HBAR". A swap or deposit
   spends testnet HBAR or a token, so the rule would need an explicit exception (testnet, capped, for example 5 HBAR
   per action).
2. **A venue on Hedera testnet.** SaucerSwap's testnet router (a Uniswap v2 style `swapExactETHForTokens`), or a
   Bonzo Finance testnet deposit. Confirm the testnet contract ids and that liquidity exists for the pair.
3. **Token association.** The operator account must associate the output HTS token (`TokenAssociateTransaction`)
   once, and hold enough testnet HBAR for fees.
4. **Execution path.** A new `server/hedera/swap.ts` that builds a `ContractExecuteTransaction` with the router call,
   behind the same intent, cap check, single-use approval and second confirm as `/api/execute`, with mainnet refused
   in code, a tripwire test, and the HashScan transaction link plus an HCS audit message on success.
5. **The agent's decision.** A `draft_hedera_intent` tool (for example "move idle testnet HBAR into USDC") so the agent
   proposes it, the user approves, and it executes.

The existing Hedera operator account and SDK client (`server/hcs/sdk-client.ts`) would be reused; no new paid key.

## Not claimed

Polymarket and news are read-only connectors, not sponsor claims.
