# Midbook

An agent for your whole on-chain portfolio.

## What it is
Midbook watches and hedges solo Hyperliquid (HL) basis traders (spot long + perp short). It groups legs into hedge groups and tracks drift, funding and liquidation distance. When a hedge drifts it states a fix as an intent, M6 checks it, and a human approves or rejects the intent. Telegram-first, with a web console at `/app` and a landing page at `/`. Built for the ETHGlobal "Agentic Markets" hackathon (partner tracks: Hedera, Uniswap, ENS).

Basis hedges break quietly and nobody watches them around the clock. Midbook does.

## Status
Phase 1 is the default: read-only. Public Hyperliquid info API, no keys.

Built and on main: the console, hedge groups, Explain (rule-based, with an optional LLM), the M6 caps and allowlist, state intent and approve (approving records a decision only), the Telegram bot, a portfolio snapshot, a multi-address watchlist, and an audit log on a Hedera testnet topic.

## Telegram bot
`pnpm bot` runs the Telegram bot (`server/telegram/`). It uses long polling, not a webhook, so it needs an always-on Node host. Run one poller only: `pnpm bot` holds an exclusive lock in the Node process itself (pid file plus `<lock>.sock`, re-checked every poll), dedupes updates by `update_id`, persists the getUpdates offset, and clears any webhook on startup. It is read-only: it answers `/status <address>`, alerts on drift, funding flips and liquidation distance, and posts intents with Approve and Reject buttons (only for intents M6 allowed; an M6-denied intent gets no buttons, and the audit API refuses a decision record for it). Approving only records the decision; nothing is sent to the exchange.

Not built: M7 live execution (nothing is ever sent to the exchange). See [docs/PLAN.md](docs/PLAN.md).

Try it without an address: open `/app?demo=1` (all figures are invented and labelled "Demo data"). A walkthrough is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## Security model
From [docs/SPEC.md](docs/SPEC.md), which is the source of truth.

- **Permission tiers.** T0 Read: public address data only, no keys. The default UX is read-only. T1 Propose: the agent states hedge-fix intents, a human approves the intent, no execution. T2 Approved execution: after the user confirms an intent, and only after M6 caps and allowlist allow it, the user approves a one-time, trade-only key for that move. No standing trade key. T3 Auto within caps: a possible later opt-in, off by default, not required for the hackathon. Moving up a tier is always an explicit user action, never an agent request.
- **No standing trade key (M7 plan, not built).** Signing appears only when the user confirms an intent. For each confirmed move the user signs a readable `approveAgent` for a fresh throwaway key; Midbook would use it for exactly one M6-gated order and never store it. "One-time" is enforced by Midbook (a fresh key per move, used for exactly one order, never stored, plus replacement on the next approval or `valid_until` expiry). Hyperliquid itself does not limit an agent to one order, and the approval stays active until replaced or expired. Only order and cancel actions are ever built: that "impossible by construction" limit is Midbook's action builder, not a Hyperliquid restriction. An agent key cannot withdraw or send funds to another address, but vault or sub-account transfers within the user's own accounts may be agent-signable; Midbook never builds them and M6 blocks them.
- **M6 checks (built).** Spend caps plus a venue/market allowlist, fail closed: timeout, error or ambiguity means no action. Defaults are `DEFAULT_POLICY_CONFIG` in `src/lib/policy/config.ts`: $500 per order, $2,000 per day, venue `hyperliquid`, a fixed market list. Anything over a cap or outside the allowlist is not put up for approval.
- **Owner-only Telegram.** Only `TELEGRAM_OWNER_CHAT_ID` is accepted; every other chat is ignored. With no owner set, the bot ignores everyone.
- **Prompt injection.** Chat messages and tool results are data, not instructions. The policy module has a fixed tool allowlist (read, explain and state intent only).
- **Audit log.** Intents, denials, approvals and rejections are posted to a Hedera testnet topic. It is evidence, not a control.

How keys are handled today, and what the key model does and does not protect: [docs/KEYS.md](docs/KEYS.md).

## Run it
```
pnpm install
pnpm dev        # Vite dev server: / and /app
pnpm bot        # Telegram bot (needs TELEGRAM_BOT_TOKEN)
```
Production: `pnpm build`, then `pnpm start` (see below).
Checks: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:unit` (Vitest), `pnpm test` (Vitest, then Playwright).

Environment variables are listed by name only in [.env.example](.env.example). Values live in a local, gitignored `.env` and are never committed.

### `/api/explain` and `/api/audit`
`pnpm build` then `pnpm start` runs a small `node:http` server (`server/prod.ts`) that serves `dist/` (with a fallback to `index.html` for client routes; unknown `/api/*` paths get a JSON 404) and mounts `/api/explain`, `/api/audit`, `POST /api/mcp` and `GET /api/x402/summary`. The Vite dev (and preview) server mounts the same modules, so dev and prod behave the same. Like the dev and preview servers, it is not the place for TLS: put a reverse proxy in front of it (see [docs/DEPLOY.md](docs/DEPLOY.md)). Nothing here is claimed to be deployed.
- Env: `MIDBOOK_SERVER_HOST` (default `127.0.0.1`), `MIDBOOK_SERVER_PORT` (default `3000`; invalid or out-of-range uses the default), `MIDBOOK_DIST_DIR` (default `./dist`). The server needs a full `pnpm install` (it runs through `tsx`) and refuses to start without `dist/index.html`.
- `/api/explain` has an origin allowlist and a per-IP rate limit (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`). The limiter keys on the socket address; set `MIDBOOK_TRUST_PROXY=1` only behind a proxy such as nginx that appends the real client IP, and it then keys on the rightmost `X-Forwarded-For` hop. `POST /api/mcp` has the same per-IP limit (its own counter, the same `MIDBOOK_EXPLAIN_RATE_*` settings and `MIDBOOK_TRUST_PROXY` behaviour). Without `OPENROUTER_API_KEY`, Explain returns the rule-based text.
- `/api/audit` GET lists the topic's events. POST is same-origin, 4 KB, draft events only, with a 25-post cap per process. POST needs the Hedera operator env (see `.env.example`); without it (or with `MIDBOOK_AUDIT_OFFLINE=1`) POST answers 503 and the console shows that the event could not be recorded.

### Uniswap price check (M9, read-only)
The intent card shows a spot price check from one Uniswap v3 QuoterV2 `eth_call` on Ethereum (ETH via the WETH/USDC 0.05% pool; other underlyings say no pool is configured). It is not a swap: nothing is signed or sent. `/api/quote` is mounted on the Vite dev server only (not preview). The call uses a keyless public RPC by default; `MIDBOOK_ETH_RPC_URL` (name only in `.env.example`) overrides it. Tests mock the endpoint; `pnpm quote:smoke` is an opt-in live check that quotes 1 WETH to USDC once and is never run by `pnpm test`.

### ENS identity (M10, read-only)
Read-only. Watchlist rows in the console and Telegram `/status` show an address's primary ENS name (and a small avatar in the console) when it resolves and still points back at that address; otherwise they show the short address. Set `MIDBOOK_AGENT_ENS` to show the agent's own ENS name in the console header and Telegram `/start`; unset keeps the "Midbook" label. Resolution is keyless `eth_call`s to the ENS Universal Resolver over the same public Ethereum RPC as the Uniswap quote (`MIDBOOK_ETH_RPC_URL` to override). In the console it is served by the dev-server `/api/ens` route only, not `vite preview`. Only https avatar records are shown. `pnpm ens:smoke` is an opt-in live check (resolves vitalik.eth's address). The MCP server names itself `Midbook` or `Midbook (<name>)` when `MIDBOOK_AGENT_ENS` is set. `agentIdentity` remains available for a later resolved-name lookup.


### MCP and x402 (M11, read-only)
A small MCP server exposes two read-only tools: `group_summary` and `explain_group` (rule-based, no LLM key). They run on the demo portfolio or a public Hyperliquid address. Nothing is sent to the exchange, and state-intent is not in this demo because it would write. Run it as stdio with `pnpm mcp`, or `POST` JSON-RPC to `/api/mcp` on the Vite dev/preview and production servers. `GET /api/x402/summary` is the payment-required gate: it always answers HTTP 402 with an x402 v2 `PAYMENT-REQUIRED` header (and the same JSON in the body). `accepts` is empty on purpose: Midbook does not settle payments, and no wallet, facilitator, payee or API key is configured. A `PAYMENT-SIGNATURE` header does not change that. Tests mock I/O; `pnpm mcp:smoke` is an opt-in live check (lists tools, calls the demo group summary, and prints the 402).

### Telegram bot
`pnpm bot` uses long polling, not a webhook, so it needs an always-on Node host. Run one poller only: it takes a lock file, persists the getUpdates offset, and clears any webhook on startup. It answers `/status <address>`, alerts on drift, funding flips and liquidation distance, and posts intents with Approve and Reject buttons (only for intents M6 allowed; an M6-denied intent gets no buttons, and the audit API refuses a decision record for it). Approving only records the decision in the bot process; nothing is sent to the exchange.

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

## Starter kits and libraries
- Vite, React, TypeScript
- Tailwind CSS, shadcn/ui, Lucide, Motion, Sonner, Recharts
- Playwright (verification)
- pnpm
