# Midbook Plan

Walking skeleton first: each milestone ends in something that runs and has an acceptance check. Times are MYT. Window: Dec 4 01:00 to Dec 7 01:00, 2026.

## Milestones

### M0 Scaffold
Vite + React + TS + Tailwind + shadcn/ui + Lucide + Motion + Sonner + Recharts, Playwright, pnpm. Routes `/` (placeholder) and `/app` (empty console). `.env.example`, `.gitignore`.
- Accept: `pnpm dev` serves both routes; `pnpm build` and `pnpm lint` pass; one Playwright test loads `/` and `/app`.

### M1 Read-only portfolio console
Given an address, fetch from the public HL info API (no keys): spot balances, perp positions, mark prices. Render in `/app`.
- Status: merged (PR #3). Scope update: Explain is framed around net PnL (funding earned + lending yield - slippage/fees) with account health, leverage and notional; only funding earned and perp unrealized PnL (context) are in the data, so lending yield, fees and slippage are labelled "not available" and net PnL is never computed. `/app?demo=1` shows invented demo data, labelled "Demo data" ("Live" for API data) in the badge and the Explain panel.
- M1b: localStorage multi-address watchlist with a tick box per address and an aggregated read-only Portfolio (pure `aggregatePortfolios`, totals show "—" unless every ticked address loaded). Merged (PR #17).
- M1c: Portfolio snapshot merged (PR #18). One Snapshot card (net PnL = funding − fees from userFunding and userFills, Cumulative/Daily chart, 7D/30D/All, $/APR) and expandable Positions rows replace the portfolio tables. Lending is always '—' (no public history); the info `portfolio` endpoint is not used because its PnL is total account PnL.
- Accept: pasting a known public address shows balances and positions matching the HL UI; invalid address shows an error toast; no key or env var needed. Playwright test with a recorded fixture.

### M2 Hedge-group view
Group spot + perp by symbol. Show drift %, funding (current, annualized, cumulative), liquidation distance, with threshold badges.
- Status: merged (PR #4).
- Decisions: cumulative funding uses the position's `cumFunding.sinceOpen` from `clearinghouseState` (shown as received = minus the value) instead of `userFunding`, which needs an open time we do not have and could only be approximated by a window. Spot balances carry no price, so spot notional is spot total times the perp mark of the underlying (an approximation).
- Accept: unit tests on the formulas from SPEC with fixed inputs; a Playwright check that a hedged group and a drifted group render the right values and badges.

### M3 Explain
Agent explains a group's state in plain words (what is off, why it matters, what is safe to ignore). Tool-result data is passed as data only.
- Status: merged (PR #7).
- Decisions: a framework-agnostic handler (`server/explain.ts`) plus a Vite plugin (`server/vite-plugin.ts`) that mounts `POST /api/explain` in dev and preview. A later deploy can wrap the same handler in a Node or Hono server. The LLM goes through OpenRouter (key and model are server-side env only). The reply is accepted only if it is JSON with the three fields and cites a number from the group; otherwise (or with no key, or on any upstream failure) the rule-based template is returned. M2 follow-ups landed here: spot dust (`MIN_LEG_RATIO`) no longer forms a hedge, and absurd liq distances (>1000%) get a portfolio-margin note.
- Accept: for the fixtures, explanation cites real numbers from the data; an injected instruction in a fixture field (e.g. a market name) is not obeyed.

### M4 Intent and approve
Agent states a hedge-fix intent (e.g. "sell X perp to cut drift to 0"). The user approves or rejects in the console. Still no execution; approval only records the decision.
- Status: merged (PR #13): pure `src/lib/draft.ts` plus a draft card in the console. Approve and reject only record the decision (localStorage, per address); the M6 verdict is shown, an over-cap intent has no Approve, and `onDraftEvent` is the hook for M8.
- Accept: intent shows size, market, expected drift after, and which cap or allowlist rule applies; approve/reject changes state; nothing sends an order.

### M5 Telegram bot
Same read, explain, and intent/approve flow via Telegram, with alerts for drift, funding flip, liquidation distance.
- Status: merged (PRs #16, #19, #22, #55) in `server/telegram/` (long polling, read-only; unit tests use a mocked Telegram API). `/status`, the three alerts and Approve/Reject on intents work. `/explain <address> [UNDERLYING]` (branch `tg-explain`) sends the console's three-part explanation for each group or the named one, through the same `handleExplain` path as `/api/explain` (LLM with its reply guard only when `OPENROUTER_API_KEY` is set, else rule-based), labelled Live (PR #55). Run against the real Telegram API on Dec 4: `/status` from the owner chat answered, and that run exposed the double reply fixed in PR #19. The Telegram audit posts (PR #22) are not live-checked.
- Accept: `/status <address>` returns group summary; an alert fires on a fixture breach; approve/reject buttons work; only the owner's chat ID is accepted.

### M6 Caps and allowlist
Per-order and per-day caps, venue/market allowlist, fail-closed checks, tool allowlist, freeze on unexpected permission requests, refusal of key/seed requests.
- Status: merged (PR #9) as a pure policy module (`src/lib/policy/`) only; the Telegram bot and the execute route call it.
- Decisions: over a cap or off the allowlist is a deny whose message says explicit human approval is needed and no action was taken; there is no auto-approve path. A permission request, an off-allowlist tool call or a key/seed request freezes the agent; every later check denies with `frozen` until an explicit `resetFreeze`. Venue, market and tool names are compared exactly with no trimming, case folding or unicode normalisation (the key/seed screen does fold case and unicode, since that only widens refusals). A zero notional is invalid data. Defaults: $500 per order, $2,000 per UTC day, Hyperliquid only; the caller passes time in and owns the day-usage state.
- Accept: tests for over-cap, off-allowlist, timeout, and injection cases all end in no action plus an explicit refusal message.

### M7 Per-move one-time key execution
The user signs a readable approveAgent for a fresh throwaway key (unnamed agent, so each approval replaces the last, with the shortest validUntil Hyperliquid allows). Midbook uses it for exactly one M6-gated order and never stores it. Midbook enforces "one-time" with a fresh key per move, used for exactly one order, never stored, plus replacement on the next approval (unnamed agent) or valid_until expiry. Hyperliquid itself does not limit an agent to one order, and the approval stays active until replaced or expired. Only order and cancel actions are ever built: that "impossible by construction" limit is Midbook's action builder, not a Hyperliquid restriction. An agent key cannot withdraw or send funds to another address, but vault or sub-account transfers within the user's own accounts may be agent-signable; Midbook never builds them and M6 blocks them. The default UX is read-only; signing appears only when the user confirms a drafted move. M6 caps and allowlist remain the gate before any approval.
- Status: built on branch `m7-execute` as the option B fallback for the demo signer, Hyperliquid TESTNET only (Jian's OK, Dec 4 3:31 PM MYT); `/pstack:interrogate` done (4 findings fixed; the one left open was fixed later in PR #33, see below); merged (PR #31). Option C is pending a wallet signature (`approveAgent` needs the master's signature, which the server does not have). The UI and docs say: "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." Flow: an approved, M6-allowed intent shows "Execute on testnet", then Confirm or Cancel; `POST /api/execute` (same guards as `/api/audit`) checks that this server process recorded the approval with identical fields and no denial, re-runs M6, enforces $500 per order on worst-case notional and $2,000 per UTC day (persisted in gitignored `.midbook/m7-daily.json`) and one execution per intent, then builds one marketable IOC perp order (testnet mid +/- 1%, HL price and size rounding), signs it with the demo signer and posts it to the pinned testnet host. Only `order` and `cancel` can be built or signed; mainnet URL, source `a` or a wrong EIP-712 domain is refused. One `executed` audit event (closed fields, scope `testnet`) goes through the shared AuditService. API server note: `/api/execute` is mounted on the Vite dev server and the production server (`pnpm start`) through one route module (`server/api/execute-route.ts`) with the `/api/audit` POST guards, and checks approvals against the same AuditService as `/api/audit` on each; without `HL_TESTNET_AGENT_KEY` it answers `not_configured`, and the production deploy leaves that key unset unless Jian decides otherwise. Live proof is operator-run (`pnpm test:live:m7`, then `pnpm hl:close --coin SOL`); it ran on Dec 4 (next line).
- Live proof (Dec 4, 4:28 PM MYT, Hyperliquid testnet, through the app flow with `pnpm test:live:m7`): a $15 SOL sell intent, stated, approved, then executed: order 66472463345 filled 0.23 SOL at 64.928 (IOC). HCS `executed` event: sequence 17 of topic 0.0.11719294 (the approval is sequence 16). The short was closed with one reduce-only IOC (`pnpm hl:close --coin SOL`): order 66472477930 filled 0.23 at 64.943; the account is flat again.
- Fixed on branch `m7-hardening` (PR #33, merged; interrogate findings 1 and 2, both Medium): `/api/audit` now refuses an `approved` event without a server-issued, single-use approval token (random 256-bit, in memory, 10-minute TTL, 500 cap, bound to the intent id and its underlying, market, side, notional and scope; sent in the `x-midbook-approval` header; compared in constant time; never in GET, logs, errors or HCS). `/api/execute` now has the explain origin allowlist and its own per-IP limit (default 5 per 60 s). Caveat, stated plainly: the token stops blind forged approvals and approvals of intents never stated through this server, but any script running in the same page can still read it and click through, so it does not prove a human. Execute still skips the browser-only freeze. The Telegram path posts in its own process and is unaffected (owner chat id check).
- Fixed on branch `sec-41` (issue #41; interrogate findings 3 and 4 of PR #33, both Low, testnet only): intent ids were `<underlying>-<ms>`, so anyone could post an intent's drafted event first and hold its token (denial of approval). The suffix is now 53 random bits. A token past its 10-minute TTL used to strand the intent; a repeated drafted post that presents the intent's current token (live or expired) now gets a fresh one, and the old one stops working. The event id alone gets nothing, since it is public on the topic once recorded. The console renews once when an approval is refused. Still accepted: a token lost with a page reload or a lost drafted reply cannot be renewed; the intent is stated again (new id).
- #40 item 5 (interrogate gaps): a ledger write failure, a leftover `.tmp` and a release across the UTC day rollover are now tested (`server/execute/ledger.test.ts`), and the bundle test builds with a fake key value in the env and greps for it (`server/execute/bundle.test.ts`). Accepted limit: `pnpm hl:close` fills do not go through the day-cap ledger; it is operator-run, reduce-only and keeps the $500 per-order cap.
- #40 item 8 (transient `getUpdates failed` lines): accepted; the loop retries with backoff and the offset is saved only after each handled update, so a failed poll re-reads from the same offset and loses no update (`server/telegram/pollLoop.test.ts`).
- Not built: option C (a fresh one-time key per move). The box holds only an authorized testnet API wallet key, not the account's own key, so approveAgent cannot be signed server-side; option C needs the user's wallet to sign it.
- Option C design note (typed data, key handling, tests, decisions for Jian): [OPTION_C.md](OPTION_C.md).
- Gate: prove it end to end on Hyperliquid testnet with a throwaway wallet before any UI. Any real order needs Jian's explicit OK for that exact action, testnet first.
- Fallback if the gate fails: option B (the Origami model), a short-lived trade-only session agent, with M6 gating every move.
- Accept: a testnet end-to-end run with a throwaway wallet shows one approveAgent, one M6-gated order, and the key not stored afterwards; only order and cancel actions are built (Midbook's action builder, not a Hyperliquid restriction).

### M8 Hedera HCS audit log
Append plans, refusals, approvals, trades to an HCS topic. Show entries with HashScan links.
- Status: merged (PR #11, testnet only). Done: event schema and serialiser (`src/lib/audit/`), HCS service, mirror reader and read-only (GET) `/api/audit` dev middleware (`server/hcs/`), `hcs:create-topic` and `hcs:post` scripts, read-only audit panel in the console (every HashScan link points at the topic page, because per-message pages 404 on testnet; entries show the sequence number, with the consensus timestamp as its tooltip; draft events get an Intent stated, Approved, Rejected or Denied badge and a human label for the reason code, while the on-chain message keeps the code). All verified with mocks, and live on testnet: topic 0.0.11719294 is created and committed in `hcs.config.json`, and messages are confirmed on HashScan (sequence 2 from the console, 16 and 17 from the M7 live proof). The console's draft events (PR #15), the Telegram decisions (PR #22) and the M7 `executed` event are wired to the service. The 25-post cap is per process and resets on restart (a runaway-loop guard, not a fee guard; testnet only).
- M7: one `executed` event per testnet order (intent id, underlying, market, side, notional, HL order id, fill status, scope `testnet`; no address or free text), posted server-side through the same AuditService. Shown as "Executed on testnet".
- M4 wiring (branch `m8-draft-events`; verified live on testnet: a drafted SOL event through the dev server posted as sequence 2 of topic 0.0.11719294, consensus 1796345866.013835104, [topic page](https://hashscan.io/testnet/topic/0.0.11719294)): every M4 draft event posts one `draft_event` message: `drafted`, `denied`, `approved` or `rejected`. A draft with an M6 deny verdict posts one `denied`, not drafted plus denied. Fields are closed (id, kind, underlying, market, side, notional, decision, reason code, scope), no free text, no user address. The browser calls `POST /api/audit` only from the click callback; the posted ids are kept in localStorage (`midbook.audit.posted.v1`) and in memory, and the server also remembers each `eventId` (a duplicate returns the first result and does not use the cap), so reloads and StrictMode never double-post. The 25-post cap is per process, and the cap counts submit attempts, failed ones included. `/api/audit` (GET and POST) and `/api/explain` run on the Vite dev server and, since PR #27, on the production server (`pnpm start`) through the same route modules. POST needs a same-origin `Origin` header, JSON, at most 4 KB and a `draft_event`; it returns fixed error codes only. The Telegram decisions (PR #22) and the M7 `executed` event post through the same service.
- Accept: each M4 to M7 event produces one HCS message visible on HashScan.

### M9 Uniswap
Quotes for spot leg and rebalancing in intent plans. Quote-only.
- Accept: an intent includes a live quote with source and timestamp.
- Status: quote-only. The intent card shows "Onchain hedge alternative: spot price check" (source, chain, pool, timestamp). Keyless Uniswap v3 QuoterV2 `eth_call` on Ethereum, ETH (WETH/USDC) only; other underlyings say no pool is configured. Served by `/api/quote` on the Vite dev server and the production server (`pnpm start`), through one guarded route module (`server/api/eth-read-route.ts`). `pnpm quote:smoke` is the opt-in live check.

### M10 ENS
ENS name for agent and user identity in console, Telegram, and MCP metadata.
- Accept: names resolve and display; fallback is the short address.
- Status: console and Telegram. Keyless read-only resolve of the primary name (ENS Universal Resolver `eth_call`, forward-checked) and the https avatar record, over the same RPC and `MIDBOOK_ETH_RPC_URL` as M9. Watchlist rows show the name and a small avatar (short address on a miss; full address in `title`); Telegram `/status` shows the name. Optional `MIDBOOK_AGENT_ENS` shows the agent's own name in the console header and Telegram `/start`. Served by `/api/ens` on the Vite dev server and the production server (`pnpm start`), through the same guarded route module as `/api/quote`. `pnpm ens:smoke` is the opt-in live check. MCP metadata (M11): `serverInfo` shows `MIDBOOK_AGENT_ENS` when it is set; it does not resolve the name.

### M11 MCP/x402
MCP server exposing read and explain tools (and state intent, no execute); x402 payment on one endpoint.
- Accept: an MCP client lists tools and gets a group summary; unpaid call gets a 402.
- Status: smallest read-only demo. Stdio MCP (`pnpm mcp`) and `POST /api/mcp` expose `group_summary` and `explain_group` over demo or a public Hyperliquid address (rule-based explain, no LLM key). State intent is omitted (it would write). `GET /api/x402/summary` always returns HTTP 402 with an x402 v2 `PAYMENT-REQUIRED` challenge; `accepts` is empty because Midbook does not settle payments (no wallet, facilitator, payee or key). `POST /api/mcp` and `GET /api/x402/summary` run on the Vite dev server and the production server (`pnpm start`). `pnpm mcp:smoke` is the opt-in live check. MCP serverInfo uses `MIDBOOK_AGENT_ENS` when set (the M10 `agentIdentity` helper is unchanged).

### M12 Landing + brand
Real landing at `/`, name/logo, demo video, "keys and quantum" note, README polish.
- Status: landing page merged (PRs #5, #8, #10, #47); the keys note is [KEYS.md](KEYS.md) (PR #20, no quantum-proof or AI-proof claim); the `/slides` pitch deck merged in PR #54 and is removed in v2 (PR #61, open): the landing is now the presentation and `/slides` redirects to `/`. The demo video is not in the repo yet; its script is [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
- Accept: landing explains product in one screen; demo recorded; note contains no quantum-proof or AI-proof claims.
- Pre-deploy checklist:
  - [x] Pre-deploy: /api/explain needs a rate limit and an origin check before any public deploy. Status: merged (PR #14, `server/explain-guard.ts`); not a public deploy. A deploy must set `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`.
  - [x] Pre-deploy: /api/audit and /api/explain are dev-server-only until a deploy server is picked; pick one (with origin check, rate limit, and the audit post cap) before any public deploy. Status: merged (PR #27, `pnpm start`, `server/prod.ts`): a `node:http` server serving `dist/` plus both routes through the same modules as the dev plugins; not deployed.

## Day targets
- **Dec 4**: M0 to M3 (read-only skeleton and explain). Stretch: start M4.
- **Dec 5**: M4, M5, M6, then M8 (HCS) if M6 is done by evening.
- **Dec 6**: M7 (only with OK), M9, M10, M11 (minimal), M12, "keys and quantum" note, demo video, submission checks. Submit before Dec 7 01:00.

## Cut line
Must ship: M0 to M6, M8, M12 basics (demo + README + attribution).
Cut in this order if behind: M11 first, then M10, then M9, then M7 live execution (demo with approved intents only). Never cut M6 or the security model text in SPEC.

## Working rules
Small focused commits, one AI_ATTRIBUTION.md row per new file, Playwright check before marking a milestone done.

## Decision log
- 2026-12-04, 5:16 AM MYT: No standing trade key; the user approves each move. An agent wallet remains a possible later opt-in tier.
- 2026-12-04, 5:24 AM MYT: A spike found that browser wallets reject HL's chainId-1337 order typed data, so Jian chose option C (per-move one-time key execution) with option B (the Origami model: a short-lived trade-only session agent, with M6 gating every move) as the fallback.
- 2026-12-04, 3:31 PM MYT: Jian authorized M7 on Hyperliquid testnet only, with the M6 caps and an interrogate review before merge. The box has only an authorized testnet API wallet (no master key), so the demo signer is the option B fallback; mainnet is hard-blocked in code and any mainnet order needs his separate OK.
- 2026-12-05: v2 positioning ([HANDOVER_V2.md](HANDOVER_V2.md)): an agent for your whole on-chain portfolio, with venues as connectors and Hyperliquid first. Tracks 1 to 5 are on PRs #60 to #64 (chat-first console and Plugins, landing as the presentation, Polymarket preview suggestions, news sources, perp + prediction hedge template), integrated with the Track 6 docs on branch `track6-submission`. Execution stays Hyperliquid testnet only with the option B demo signer; Polymarket is preview only.
