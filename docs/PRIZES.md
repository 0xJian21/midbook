# Prize tracks: Hedera, Uniswap, ENS

**Requirement text not yet quoted.** ethglobal.com refuses automated reads (HTTP 403 on
`/events/agenticmarkets/prizes`), so the exact prize wording below is a placeholder. Paste each sponsor's
requirement into the "Requirement (verbatim)" line from the live page before submitting, and check the mapping
against it. Everything in the "Midbook" columns is verified against this repo at `v6-demo`.

## Hedera

Requirement (verbatim): _paste from the prize page_.

| What we show | Where in the code | Demo moment |
|---|---|---|
| Every intent, approval and fill is a message on a Hedera testnet HCS topic (`0.0.11719294`), with the hash of the record | `server/hcs/` (SDK client, service, mirror reader), `server/api/audit-route.ts`, `hcs.config.json` | Beat 2, 2:10: the Hedera receipt on the intent card shows Intent, Approval and Fill sequence numbers |
| Verify re-reads each message from the public mirror node and checks its hash | `src/HederaReceipt.tsx`, `src/AuditLog.tsx` | Click **Verify**, then **HashScan** |
| The activity log of all audit events | `src/AuditLog.tsx` (Portfolio → Activity) | Beat 2, 0:55 |
| Testnet only: topic create and messages, never an HBAR transfer | `server/hcs/*.test.ts` (tripwire test) | Say it in Beat 1 |

**Is audit receipts on HCS the best fit?** HCS is Hedera's consensus service, so an append-only audit trail for
agent actions is a direct use of it. If the page has a separate track for AI agents (for example the Hedera Agent
Kit) or for tokenisation, Midbook does not use the Agent Kit or HTS today, so the consensus / general track is the
fit. A gap you could close tonight only if that track asks for it: post the agent's ENS name and the policy caps
as a first "agent registered" HCS message (one more `audit` event type, about 20 lines).

## Uniswap

Requirement (verbatim): _paste from the prize page_.

| What we show | Where in the code | Demo moment |
|---|---|---|
| Uniswap v3 LP positions of a wallet read on Ethereum (range, amounts, fees, delta), hedged with a Hyperliquid short | `server/defi/defi.ts`, `/api/defi/lp`, `src/LpPage.tsx`, `src/lib/lp.ts` | Beat 2, 2:30: LP and margin, the four dollar lines and the animation |
| Spot price check for the hedge: one v3 QuoterV2 `eth_call` (WETH/USDC 0.05%) on every ETH intent | `server/quote/quote.ts`, `/api/quote`, `src/DraftCard.tsx` (QuoteBlock) | An ETH intent card |
| No swap is executed; reads only | `server/quote/quote.test.ts`, `e2e/quote.spec.ts` | Say "reads only" |

Gap: if the prize asks for a swap or the Uniswap API / v4 hooks, Midbook does not do that (quote and LP reads
only). Not closable tonight without a new execution path.

## ENS

Requirement (verbatim): _paste from the prize page_.

| What we show | Where in the code | Demo moment |
|---|---|---|
| The agent's own ENS name, `midbook.eth` on Sepolia, in the sidebar chip, Settings and every Hedera receipt ("Signed off by midbook.eth") | `src/AgentChip.tsx`, `server/ens/`, `/api/ens?agent=1`, `docs/ENS_AGENT.md` | Beat 2, 2:40 |
| Wallets added by ENS name; primary names and avatars on the watchlist | `server/ens/ens.ts`, `src/Console.tsx` | Add a wallet as `name.eth` |
| Roadmap: a subname per user (`alice.midbook.eth`) as their agent ID; the agent's text records as an agent card for a marketplace | Not built | Beat 3, 2:58 |

**Gap you can close tonight:** `midbook.eth` resolves on Sepolia but has **no text records yet**
(`/api/ens?agent=1` returns `records: {}` at 20:05 MYT). Publish `description`, `url`, `hedera-topic` and
`permissions`; the chip and Settings show them as soon as they exist.

**Sepolia subnames tonight?** Creating a subname is one transaction from the `midbook.eth` owner on the Sepolia
NameWrapper or registry (`setSubnodeRecord`), paid in Sepolia ETH from a faucet, so the cost is zero in real
money. Doing it per user needs a signer that owns `midbook.eth` on the server, which is a new key and a new
write path: not tonight. One demo subname made by hand from the ENS app (for example `demo.midbook.eth`) is
cheap and safe if you want to show it.
