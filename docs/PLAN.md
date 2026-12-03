# Midbook Plan

Walking skeleton first: each milestone ends in something that runs and has an acceptance check. Times are MYT. Window: Dec 4 01:00 to Dec 7 01:00, 2026.

## Milestones

### M0 Scaffold
Vite + React + TS + Tailwind + shadcn/ui + Lucide + Motion + Sonner + Recharts, Playwright, pnpm. Routes `/` (placeholder) and `/app` (empty console). `.env.example`, `.gitignore`.
- Accept: `pnpm dev` serves both routes; `pnpm build` and `pnpm lint` pass; one Playwright test loads `/` and `/app`.

### M1 Read-only portfolio console
Given an address, fetch from the public HL info API (no keys): spot balances, perp positions, mark prices. Render in `/app`.
- Status: implemented in the M1 change; awaiting review and merge, not yet accepted.
- Accept: pasting a known public address shows balances and positions matching the HL UI; invalid address shows an error toast; no key or env var needed. Playwright test with a recorded fixture.

### M2 Hedge-group view
Group spot + perp by symbol. Show drift %, funding (current, annualized, cumulative), liquidation distance, with threshold badges.
- Status: implemented on branch `m2-hedge-groups`; awaiting review and merge, not yet accepted.
- Decisions: cumulative funding uses the position's `cumFunding.sinceOpen` from `clearinghouseState` (shown as received = minus the value) instead of `userFunding`, which needs an open time we do not have and could only be approximated by a window. Spot balances carry no price, so spot notional is spot total times the perp mark of the underlying (an approximation).
- Accept: unit tests on the formulas from SPEC with fixed inputs; a Playwright check that a hedged group and a drifted group render the right values and badges.

### M3 Explain
Agent explains a group's state in plain words (what is off, why it matters, what is safe to ignore). Tool-result data is passed as data only.
- Accept: for the fixtures, explanation cites real numbers from the data; an injected instruction in a fixture field (e.g. a market name) is not obeyed.

### M4 Draft and approve
Agent drafts a hedge fix (e.g. "sell X perp to cut drift to 0"). The user approves or rejects in the console. Still no execution; approval only records the decision.
- Accept: draft shows size, market, expected drift after, and which cap or allowlist rule applies; approve/reject changes state; nothing sends an order.

### M5 Telegram bot
Same read, explain, and draft/approve flow via Telegram, with alerts for drift, funding flip, liquidation distance.
- Accept: `/status <address>` returns group summary; an alert fires on a fixture breach; approve/reject buttons work; only the owner's chat ID is accepted.

### M6 Caps and allowlist
Per-order and per-day caps, venue/market allowlist, fail-closed checks, tool allowlist, freeze on unexpected permission requests, refusal of key/seed requests.
- Accept: tests for over-cap, off-allowlist, timeout, and injection cases all end in no action plus an explicit refusal message.

### M7 Per-move signed execution
The connected wallet signs exactly the approved draft (one action, one signature). Only order actions are built, so the withdraw/transfer path is impossible by construction. M6 caps and allowlist remain the gate before any signature request is shown.
- Status: held until M4 and M6 are merged.
- Spike first: before any build, work out how an injected wallet (wagmi/viem) can sign HL order actions (EIP-712; check HL's chainId and phantom-agent signing quirks with MetaMask or Rabby).
- Accept: connected-wallet per-move signing works and disconnect/revoke works; withdraw and transfer are impossible by construction (not in the tool list); any real signed order needs Jian's explicit OK for that exact action, testnet first.

### M8 Hedera HCS audit log
Append plans, refusals, approvals, trades to an HCS topic. Show entries with HashScan links.
- Accept: each M4 to M7 event produces one HCS message visible on HashScan.

### M9 Uniswap
Quotes for spot leg and rebalancing in drafted plans. Quote-only.
- Accept: a draft includes a live quote with source and timestamp.

### M10 ENS
ENS name for agent and user identity in console, Telegram, and MCP metadata.
- Accept: names resolve and display; fallback is the short address.

### M11 MCP/x402
MCP server exposing read and explain tools (and draft, no execute); x402 payment on one endpoint.
- Accept: an MCP client lists tools and gets a group summary; unpaid call gets a 402.

### M12 Landing + brand
Real landing at `/`, name/logo, demo video, "keys and quantum" note, README polish.
- Accept: landing explains product in one screen; demo recorded; note contains no quantum-proof or AI-proof claims.

## Day targets
- **Dec 4**: M0 to M3 (read-only skeleton and explain). Stretch: start M4.
- **Dec 5**: M4, M5, M6, then M8 (HCS) if M6 is done by evening.
- **Dec 6**: M7 (only with OK), M9, M10, M11 (minimal), M12, "keys and quantum" note, demo video, submission checks. Submit before Dec 7 01:00.

## Cut line
Must ship: M0 to M6, M8, M12 basics (demo + README + attribution).
Cut in this order if behind: M11 first, then M10, then M9, then M7 live execution (demo with approved drafts only). Never cut M6 or the security model text in SPEC.

## Working rules
Small focused commits, one AI_ATTRIBUTION.md row per new file, Playwright check before marking a milestone done.

## Decision log
- 2026-12-04 (MYT): Execution model B. The user connects their wallet only to sign each drafted move: one action and one signature. No HL agent wallet and no standing trade key. An agent wallet remains a possible later opt-in tier. Reason: no standing trade key. Decided by Jian at 5:16 AM MYT.
