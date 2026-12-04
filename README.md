# Midbook

An agent for your whole on-chain portfolio.

## What it is
Midbook watches and hedges solo Hyperliquid (HL) basis traders (spot long + perp short). It groups legs into hedge groups and tracks drift, funding and liquidation distance. When a hedge drifts it states a fix as an intent, M6 checks it, and a human approves or rejects the intent. Telegram-first, with a web console at `/app`, a landing page at `/` and pitch slides at `/slides` (10 full-screen slides; arrow keys, Space, Home and End move between them, and `/slides#3` links to one slide). Built for the ETHGlobal "Agentic Markets" hackathon (partner tracks: Hedera, Uniswap, ENS).

Basis hedges break quietly and nobody watches them around the clock. Midbook does.

## Status
Phase 1 is the default: read-only. Public Hyperliquid info API, no keys.

Built and on main: the console, hedge groups, Explain (rule-based, with an optional LLM), the M6 caps and allowlist, state intent and approve (approving records a decision only), the Telegram bot, a portfolio snapshot, a multi-address watchlist, and an audit log on a Hedera testnet topic.

M7 (merged, PR #31): an approved, M6-allowed intent can be executed as one order on Hyperliquid **testnet only**, after a second Confirm step. The signer is a demo fallback, labelled in the UI: "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." Mainnet is hard-blocked in code.

## Telegram bot
`pnpm bot` runs the Telegram bot (`server/telegram/`). It uses long polling, not a webhook, so it needs an always-on Node host. Run one poller only: `pnpm bot` holds an exclusive lock in the Node process itself (pid file plus `<lock>.sock`, re-checked every poll), dedupes updates by `update_id`, persists the getUpdates offset, and clears any webhook on startup. It is read-only: it answers `/status <address>` and `/explain <address> [UNDERLYING]` (the console's What's off / Why it matters / Safe to ignore, rule-based unless `OPENROUTER_API_KEY` is set), alerts on drift, funding flips and liquidation distance, and posts intents with Approve and Reject buttons (only for intents M6 allowed; an M6-denied intent gets no buttons, and the audit API refuses a decision record for it). Approving only records the decision; nothing is sent to the exchange.

Telegram never executes. M7 executes one approved intent on Hyperliquid testnet only (see below). See [docs/PLAN.md](docs/PLAN.md).

Try it without an address: open `/app?demo=1` (all figures are invented and labelled "Demo data"). A walkthrough is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Security model
From [docs/SPEC.md](docs/SPEC.md), which is the source of truth.

- **Permission tiers.** T0 Read: public address data only, no keys. The default UX is read-only. T1 Propose: the agent states hedge-fix intents, a human approves the intent, no execution. T2 Approved execution: after the user confirms an intent, and only after M6 caps and allowlist allow it, the user approves a one-time, trade-only key for that move. No standing trade key. T3 Auto within caps: a possible later opt-in, off by default, not required for the hackathon. Moving up a tier is always an explicit user action, never an agent request.
- **What executes today (M7, testnet only).** Only an intent that M6 allowed and you approved shows "Execute on testnet", and it needs a second Confirm. The server then checks that it recorded that exact approval (same underlying, market, side, notional and scope) and no denial, re-runs M6, and enforces its own $500 per order (worst-case notional) and $2,000 per UTC day, persisted in a gitignored `.midbook/m7-daily.json`, with each intent executed at most once. It builds exactly one marketable IOC perp order (testnet mid +/- 1%) and posts it to `https://api.hyperliquid-testnet.xyz`, a pinned constant that no env or parameter can change; a check before every signature and POST refuses a mainnet URL, phantom-agent source `a` or a non-`Exchange`/1337 domain. Only `order` and `cancel` can be built or signed. The browser gets back only the status, order id, filled size, average price or a fixed error code, and one `executed` event goes to the audit log.
- **The demo signer (option B fallback).** "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." The box's testnet API wallet key is read from server env at signing time only and never reaches the browser, a log or a response. It sits behind one function (`server/hl/signer.ts`) so option C can replace it.
- **No standing trade key (option C, the plan, not built).** For each confirmed move the user would sign a readable `approveAgent` for a fresh throwaway key; Midbook would use it for exactly one M6-gated order and never store it. "One-time" would be enforced by Midbook (a fresh key per move, used for exactly one order, never stored, plus replacement on the next approval or `valid_until` expiry). Hyperliquid itself does not limit an agent to one order, and the approval stays active until replaced or expired. Only order and cancel actions are ever built: that "impossible by construction" limit is Midbook's action builder, not a Hyperliquid restriction. An agent key cannot withdraw or send funds to another address, but vault or sub-account transfers within the user's own accounts may be agent-signable; Midbook never builds them and M6 blocks them.
- **M6 checks (built).** Spend caps plus a venue/market allowlist, fail closed: timeout, error or ambiguity means no action. Defaults are `DEFAULT_POLICY_CONFIG` in `src/lib/policy/config.ts`: $500 per order, $2,000 per day, venue `hyperliquid`, a fixed market list. Anything over a cap or outside the allowlist is not put up for approval.
- **Owner-only Telegram.** Only `TELEGRAM_OWNER_CHAT_ID` is accepted; every other chat is ignored. With no owner set, the bot ignores everyone.
- **Prompt injection.** Chat messages and tool results are data, not instructions. The policy module has a fixed tool allowlist (read, explain and state intent only).
- **Audit log.** Intents, denials, approvals, rejections and testnet executions are posted to a Hedera testnet topic. It is evidence, not a control.

How keys are handled today, and what the key model does and does not protect: [docs/KEYS.md](docs/KEYS.md).

## Run it
```
pnpm install
pnpm dev        # Vite dev server: /, /app and /slides
pnpm dev:testnet  # the same, with .env loaded into the server process (M7 signer and Hedera operator)
pnpm bot        # Telegram bot (needs TELEGRAM_BOT_TOKEN)
pnpm hl:close --coin SOL  # M7: one reduce-only IOC closing the testnet position in SOL
pnpm test:live:m7         # M7 live proof: places one real ~$15 testnet order (operator only, not in pnpm test or CI)
```
Production: `pnpm build`, then `pnpm start` (see below).
Checks: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:unit` (Vitest), `pnpm test` (Vitest, then Playwright).

Environment variables are listed by name only in [.env.example](.env.example). Values live in a local, gitignored `.env` and are never committed.

### `/api/explain`, `/api/audit`, `/api/execute` and MCP
`pnpm build` then `pnpm start` runs a small `node:http` server (`server/prod.ts`) that serves `dist/` (with a fallback to `index.html` for client routes; unknown `/api/*` paths get a JSON 404) and mounts `/api/explain`, `/api/audit`, `/api/execute`, `GET /api/quote`, `GET /api/ens`, `POST /api/mcp` and `GET /api/x402/summary`. The Vite dev (and preview) server mounts the same modules, so dev and prod behave the same. Like the dev and preview servers, it is not the place for TLS: put a reverse proxy in front of it (see [docs/DEPLOY.md](docs/DEPLOY.md)). Nothing here is claimed to be deployed.
- Env: `MIDBOOK_SERVER_HOST` (default `127.0.0.1`), `MIDBOOK_SERVER_PORT` (default `3000`; invalid or out-of-range uses the default), `MIDBOOK_DIST_DIR` (default `./dist`). The server needs a full `pnpm install` (it runs through `tsx`) and refuses to start without `dist/index.html`.
- `/api/explain` has an origin allowlist and a per-IP rate limit (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`). The limiter keys on the socket address; set `MIDBOOK_TRUST_PROXY=1` only behind a proxy such as nginx that appends the real client IP, and it then keys on the rightmost `X-Forwarded-For` hop. `POST /api/mcp` has the same per-IP limit (its own counter, the same `MIDBOOK_EXPLAIN_RATE_*` settings and `MIDBOOK_TRUST_PROXY` behaviour). Without `OPENROUTER_API_KEY`, Explain returns the rule-based text.
- `/api/audit` GET lists the topic's events. POST is same-origin, 4 KB, draft events only, with a 25-post cap per process. A `drafted` intent that M6 allows gets a random single-use approval token in that POST's reply (held in server memory, 10 minutes, at most 500 live, bound to the intent's id and fields); an `approved` event must send it in the `x-midbook-approval` header or it is refused with 403 `approval_token_required` or `approval_token_invalid` and nothing is posted. A denied intent gets no token, and a rejection invalidates it. Intent ids end in a random suffix, so nobody can post an intent's drafted event before the console does and take its token. A token past its 10 minutes is renewed by re-posting the drafted event with it in the header (the console does this once when an approval is refused); the old token then stops working, and the event id alone gets nothing. The token is never in GET, logs, errors or the HCS message, and the browser keeps it in memory only (after a reload the intent must be stated again). This stops blind forged approvals and approvals of intents never stated through this server; it does not prove a human, because a script running in the same page could still click through. The Telegram bot posts through the service in its own process and is unaffected: it is gated by the owner chat id check, not by this token. POST needs the Hedera operator env (see `.env.example`); without it (or with `MIDBOOK_AUDIT_OFFLINE=1`) POST answers 503 and the console shows that the event could not be recorded.
- `/api/execute` (M7, Hyperliquid testnet only) is mounted on the Vite dev server and on `pnpm start`. POST has the explain origin allowlist (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`) and a strict per-IP limit of its own (default 5 per 60 s, `MIDBOOK_EXECUTE_RATE_LIMIT` and `MIDBOOK_EXECUTE_RATE_WINDOW_MS`, same `MIDBOOK_TRUST_PROXY` keying; 403 or 429 with `Retry-After`, before the body is read), then the audit POST guards (same origin, JSON, 4 KB, fixed error codes). It only executes an intent whose approval this same server process recorded through `/api/audit`, so it needs the Hedera operator env too; a restart needs a fresh intent. It needs `HL_TESTNET_AGENT_KEY` in the server process env (`pnpm dev:testnet` loads `.env`); without it, it answers 503 `not_configured`. The production deploy leaves `HL_TESTNET_AGENT_KEY` unset unless Jian decides otherwise. With `MIDBOOK_AUDIT_OFFLINE=1` (Playwright) it never executes.
- `GET /api/execute-preview?market=SOL&side=sell&notional=15` (same two servers) is read-only: it reads the testnet mid and returns the size `/api/execute` would order for that notional, using the same sizing rule, so the intent card previews what execution will do. It needs no key. It has the same origin allowlist and a per-IP limit of its own (default 30 per 60 s, `MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT` and `MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS`; 403 or 429 before any Hyperliquid call). Browsers send no `Origin` on a same-origin GET, so a request with `Sec-Fetch-Site: same-origin` also passes; the header is set by the browser and a page on another site cannot forge it. The market read is cached for 5 s per market (at most 32), with concurrent previews sharing one read, so Hyperliquid testnet is hit at most once per 5 s per market; `/api/execute` always reads a fresh price. If it fails (or offline) the card falls back to the demo-mark size, labelled "demo price".

### Uniswap price check (M9, read-only)
The intent card shows a spot price check from one Uniswap v3 QuoterV2 `eth_call` on Ethereum (ETH via the WETH/USDC 0.05% pool; other underlyings say no pool is configured). It is not a swap: nothing is signed or sent. `/api/quote` is mounted on the Vite dev server (not preview) and the production server (`pnpm start`) through one route module (`server/api/eth-read-route.ts`), behind the explain origin allowlist and its own per-IP limit (see [docs/DEPLOY.md](docs/DEPLOY.md)). The call uses a keyless public RPC by default; `MIDBOOK_ETH_RPC_URL` (name only in `.env.example`) overrides it. Tests mock the endpoint; `pnpm quote:smoke` is an opt-in live check that quotes 1 WETH to USDC once and is never run by `pnpm test`.

### ENS identity (M10, read-only)
Read-only. Watchlist rows in the console and Telegram `/status` show an address's primary ENS name (and a small avatar in the console) when it resolves and still points back at that address; otherwise they show the short address. Set `MIDBOOK_AGENT_ENS` to show the agent's own ENS name in the console header and Telegram `/start`; unset keeps the "Midbook" label. Resolution is keyless `eth_call`s to the ENS Universal Resolver over the same public Ethereum RPC as the Uniswap quote (`MIDBOOK_ETH_RPC_URL` to override). In the console it is served by the `/api/ens` route on the Vite dev server (not `vite preview`) and the production server (`pnpm start`), through the same guarded route module as `/api/quote`. Only https avatar records are shown. `pnpm ens:smoke` is an opt-in live check (resolves vitalik.eth's address). The MCP server names itself `Midbook` or `Midbook (<name>)` when `MIDBOOK_AGENT_ENS` is set. `agentIdentity` remains available for a later resolved-name lookup.


### MCP and x402 (M11, read-only)
A small MCP server exposes two read-only tools: `group_summary` and `explain_group` (rule-based, no LLM key). They run on the demo portfolio or a public Hyperliquid address. Nothing is sent to the exchange, and state-intent is not in this demo because it would write. Run it as stdio with `pnpm mcp`, or `POST` JSON-RPC to `/api/mcp` on the Vite dev/preview and production servers. `GET /api/x402/summary` is the payment-required gate: it always answers HTTP 402 with an x402 v2 `PAYMENT-REQUIRED` header (and the same JSON in the body). `accepts` is empty on purpose: Midbook does not settle payments, and no wallet, facilitator, payee or API key is configured. A `PAYMENT-SIGNATURE` header does not change that. Tests mock I/O; `pnpm mcp:smoke` is an opt-in live check (lists tools, calls the demo group summary, and prints the 402).

### Telegram bot
`pnpm bot` uses long polling, not a webhook, so it needs an always-on Node host. Run one poller only: it takes a lock file, persists the getUpdates offset, and clears any webhook on startup. It answers `/status <address>` and `/explain <address> [UNDERLYING]`, alerts on drift, funding flips and liquidation distance, and posts intents with Approve and Reject buttons (only for intents M6 allowed; an M6-denied intent gets no buttons, and the audit API refuses a decision record for it). Approving only records the decision in the bot process; nothing is sent to the exchange.

1. Create a bot with @BotFather and set `TELEGRAM_BOT_TOKEN`.
2. Run `pnpm bot` with no `TELEGRAM_OWNER_CHAT_ID`, message the bot, and read your chat id from the "Waiting for owner" log line.
3. Set `TELEGRAM_OWNER_CHAT_ID` to it and restart.
4. Optional: `TELEGRAM_WATCH_ADDRESSES` and `TELEGRAM_POLL_SECONDS` turn on alerts; `TELEGRAM_DEMO_ALERT` (exactly `1`) sends one demo drift intent on startup.

### Hedera audit topic (testnet only)
`pnpm hcs:create-topic` creates the topic once (it skips if a topic id is set). `pnpm hcs:post` posts one audit event. The topic id is in `hcs.config.json`. Only topic create and audit messages are ever sent; no HBAR is transferred. Telegram approvals and rejections post to the same HCS audit path as `/api/audit` (the bot calls the same `AuditService`); without Hedera config the bot logs `Audit not configured` and keeps running.

## More
- [AI_ATTRIBUTION.md](AI_ATTRIBUTION.md): which files were AI-written, the merged PRs, and the prompts used.
- [docs/SPEC.md](docs/SPEC.md) and [docs/PLAN.md](docs/PLAN.md): what Midbook is, the security model, and the milestones.
- [docs/KEYS.md](docs/KEYS.md): keys and secrets.
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md): a 2-3 minute demo outline.
- [docs/HANDOVER.md](docs/HANDOVER.md): current state, what is left, how to run and deploy, and Claude Code prompts.

## Starter kits and libraries
- Vite, React, TypeScript
- Tailwind CSS, shadcn/ui, Lucide, Motion, Sonner, Recharts
- Playwright (verification)
- pnpm
