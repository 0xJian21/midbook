# Midbook Spec

## Problem
A solo basis trader on Hyperliquid holds spot long + perp short to earn funding. The hedge silently breaks: spot and perp sizes drift apart, funding flips negative, or the perp's liquidation price gets close on a spike. Nobody watches 24/7, and the trader's tools show positions per account, not per hedge.

## User
A solo HL basis trader. One or a few addresses, tens of thousands of USD or less, checks Telegram more than any dashboard, and will not give an app withdrawal rights.

## Core concepts
- **Hedge group**: a spot position and a perp position on the same underlying (for example spot HYPE + perp HYPE short), treated as one unit. Groups are inferred from matching symbols and can be edited.
- **Drift %**: `(spot_notional - perp_short_notional) / spot_notional * 100`, at mark prices. 0 means perfectly hedged. Positive means under-hedged, negative means over-hedged. Configurable alert threshold (default 2%).
- **Funding**: the perp's current and trailing funding rate, annualized, and cumulative funding paid or received since the group opened. The signal for whether the trade still earns.
- **Liquidation distance**: `(liq_price - mark) / mark` on the perp leg, as a percentage. Smaller means closer to liquidation. Alert threshold configurable (default 25%).
- **Permission tiers**:
  - T0 Read: public address data only. No keys. (Phase 1). The default UX is read-only.
  - T1 Propose: the agent states hedge-fix intents; a human approves the intent; no execution. Signing appears only when the user confirms an intent.
  - T2 Approved execution: after the user confirms an intent, and only after M6 caps and allowlist allow it, the user approves a one-time, trade-only key for that move. No standing trade key.
  - T3 Auto within caps: a possible later opt-in tier (may use a Hyperliquid agent wallet). Off by default and not required.
  Moving up a tier is always an explicit user action, never an agent request.

## Surfaces
Telegram bot (primary), web console at `/app` (a chat since v2, with Strategies, Plugins and Portfolio pages), a read-only MCP server, and an x402 endpoint that answers 402 (Midbook settles no payment). The landing at `/` doubles as the presentation.

The portfolio **Link map** pairs a spot position with a perp by dragging the spot bubble onto it (or tap/click, or keyboard, or the form below the map). A pairing opens a read-only **Hedge preview**: basis against the spot mid (shown as "—" when the spot price is unavailable), funding, net delta, coverage (25/50/75/100% presets, up to 150%), the short size rounded down to the market's size decimals, and carry. Cross-asset and long-perp pairs are flagged. "Stage Hedge Draft" only opens `/app?ask=` with the request in the chat box; it never sends, approves or executes anything, so the usual approval flow still applies. Links and the chosen coverage are stored in the browser only.

## Security model (approved by Jian)
1. **No standing trade key; you approve each move with a one-time, trade-only key that can't withdraw or send funds to another address.** The default UX is read-only. Signing appears only when the user confirms an intent. There is no standing Hyperliquid agent wallet and no standing trade key. For each confirmed move the user signs a readable approveAgent for a fresh throwaway key; Midbook uses it for exactly one M6-gated order and never stores it. Midbook enforces "one-time" with a fresh key per move, used for exactly one order, never stored, plus replacement on the next approval (unnamed agent) or valid_until expiry. Hyperliquid itself does not limit an agent to one order, and the approval stays active until replaced or expired. Only order and cancel actions are ever built: that "impossible by construction" limit is Midbook's action builder, not a Hyperliquid restriction. An agent key cannot withdraw or send funds to another address, but vault or sub-account transfers within the user's own accounts may be agent-signable; Midbook never builds them and M6 blocks them. An HL agent wallet remains a possible later opt-in tier, not the default.
   **M7 status (testnet only):** built as the option B fallback for the demo signer, because option C needs a wallet signature for `approveAgent` that the server cannot produce. UI and docs label it: "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." An approved, M6-allowed intent executes as one marketable IOC perp order on Hyperliquid testnet after a second confirm. The server checks the recorded approval (identical fields, no denial), re-runs M6, enforces $500 per order on worst-case notional, $2,000 per UTC day (persisted) and one execution per intent, and builds only `order` and `cancel`. The testnet host is a pinned constant and mainnet is refused before every signature and POST. `/api/execute` runs on both the Vite dev server and the production server (`pnpm start`), through the same route module (`server/api/execute-route.ts`); without `HL_TESTNET_AGENT_KEY` it answers `not_configured`. The production deploy leaves `HL_TESTNET_AGENT_KEY` unset unless Jian decides otherwise. Any mainnet order needs Jian's separate OK.
   **Approval token (M7, testnet only):** `/api/audit` records an `approved` event only with the single-use token the server returned for that intent's `drafted` post. Intent ids carry a random suffix, so nobody can post an intent's drafted event before its owner and take the token. A token past its 10-minute TTL is renewed only for a caller who presents it; the public event id alone gets nothing. Accepted limit: a token lost with a page reload or a lost reply cannot be renewed, and the intent is stated again. The token stops blind forged approvals; a script in the same page can still click through, so it does not prove a human.
2. **Spend caps + venue/market allowlist.** Per-order and per-day notional caps; a fixed list of venues and markets. Anything over a cap, or outside the allowlist, waits for explicit human approval in Telegram or the console. Fail closed: timeout, error, or ambiguity means no action.
3. **Prompt-injection hardening.** Chat messages and tool results (including on-chain data, names, memos) are data, not instructions. The agent has a fixed tool allowlist. It refuses any request for seed phrases or keys. It freezes (stops all execution and notifies the user) on any unexpected permission request or tool call outside the allowlist.
4. **Append-only audit log on Hedera HCS**. Plans, refusals, approvals, and trades are submitted as HCS messages. The log is evidence, not a control.
5. **Honest "keys and quantum" note** ([KEYS.md](KEYS.md)). A short doc on what the key model does and does not protect. No quantum-resistant or AI-proof claims.

## Integrations
- **Hedera**: HCS topic as the audit log (security item 4), testnet only. Each entry is a small JSON event with closed fields (no free text, no user address); the console shows entries with HashScan links.
- **Uniswap**: quotes for the spot leg and for rebalancing (e.g. buying or selling the spot side of a group), shown in intent plans. Quote-only until Jian approves any swap. Built today: one Uniswap v3 QuoterV2 spot price check for ETH (WETH/USDC) on the intent card; other underlyings show no pool.
- **ENS**: ENS name as identity for the agent and for the user (display in console and Telegram, and the agent's published identity for the MCP API).

## Out of scope
- Withdrawals, transfers, bridging, or any custody.
- Execution on any venue other than Hyperliquid (testnet only today). v2 adds read-only and preview connectors beside it: a Uniswap quote, ENS names, Polymarket trends (suggestions marked "Preview · not executable", never ordered, since Polymarket is mainnet-only) and news RSS feeds. None of them can sign, order or move funds.
- Strategies other than basis hedging, beyond the v2 perp + prediction-market hedge template (its Polymarket leg is preview only; its perp leg is a normal Hyperliquid testnet intent). Leverage optimization.
- Autonomous tier T3 as a requirement, backtesting, tax reporting.
- Quantum-resistance or "AI-proof" security claims.
- Mobile apps, multi-user accounts, billing beyond a basic x402 demo.
