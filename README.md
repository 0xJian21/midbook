# Midbook

An agent for your whole on-chain portfolio.

Midbook watches solo Hyperliquid basis traders (spot long + perp short). It groups the legs into hedge groups and tracks drift, funding and liquidation distance, then explains in plain words what is off. When a hedge drifts it states the fix as an intent. A policy (M6) checks the intent against spend caps and an allowlist, and a human approves or rejects it. An approved intent can then be executed as one order on Hyperliquid **testnet**, after a second Confirm. Every step is recorded on a Hedera testnet audit topic. Midbook is Telegram-first, with a web console, pitch slides and a read-only MCP API. It was built for the ETHGlobal "Agentic Markets" hackathon (Dec 4 to Dec 7, 2026).

Basis hedges break quietly and nobody watches them around the clock. Midbook does.

## Try it

```
pnpm install
pnpm dev
```

Then open:
- `http://localhost:5173/`: the landing page.
- `http://localhost:5173/app?demo=1`: the console on invented demo data, labelled "Demo data". It needs no keys and no env.
- `http://localhost:5173/slides`: the 10-slide pitch deck. Arrow keys, Space, Home and End move between slides, and `/slides#3` opens slide 3.
- `http://localhost:5173/app`: paste any public Hyperliquid address to see live data.

**Hosted demo:** the link is in the submission form. It changes when the host restarts, so it is not in this file. The hosted demo has no server secrets. That means Explain is rule-based, the audit log can be read but new events are not posted, and Execute is not available.

**Video:** linked from the submission form. A timed walkthrough is in [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## What is real, what is demo, what is testnet

| | Where | Status |
| --- | --- | --- |
| Portfolio, hedge groups, drift, funding, liquidation distance, snapshot, watchlist | Console, Telegram `/status` | Real: the public Hyperliquid info API, no keys. `/app?demo=1` swaps in invented figures, labelled "Demo data". |
| Explain (what's off, why it matters, safe to ignore) | Console, Telegram `/explain` | Real. Rule-based by default. Uses an LLM through OpenRouter if `OPENROUTER_API_KEY` is set, and accepts its reply only if it cites the group's own numbers. |
| Intents, M6 caps and allowlist, approve and reject | Console, Telegram buttons | Real. Approving records a decision only. An intent over a cap gets no Approve button. |
| Execute | Console | **Hyperliquid testnet only.** One IOC order after Approve and Confirm, signed by a labelled demo signer (option B, below). It ran live on Dec 4 (testnet order 66472463345, audit seq 15 to 17). Mainnet is blocked in code. |
| Audit log | Console, HashScan | **Hedera testnet.** Topic [0.0.11719294](https://hashscan.io/testnet/topic/0.0.11719294). |
| Uniswap price check, ENS names | Console, Telegram `/status` | Real and read-only, on Ethereum mainnet `eth_call`s. Nothing is signed or swapped. |
| MCP, x402 | `pnpm mcp`, `POST /api/mcp`, `GET /api/x402/summary` | Real and read-only. The x402 gate always answers 402, and no payment is ever settled. |

Not built: option C (a per-move key approved by your wallet), a wallet signing prompt, x402 settlement, mainnet trading, a close-position action in the console (closing is the CLI `pnpm hl:close`), and stating an intent from Telegram. See [docs/OPTION_C.md](docs/OPTION_C.md).

## Sponsor integrations

| Sponsor | What Midbook does with it | Code |
| --- | --- | --- |
| Hedera | Consensus Service audit topic on testnet. Intents, denials, approvals, rejections and testnet executions are posted as closed-field messages. The console reads them back from the public mirror node, with HashScan links. Only one topic create and audit messages are sent. No HBAR is transferred. | `server/hcs/` (`service.ts`, `mirror.ts`, `sdk-client.ts`), `src/lib/audit/`, `src/AuditLog.tsx`, `hcs.config.json` |
| Uniswap | A read-only v3 QuoterV2 price check for the ETH spot leg (WETH/USDC 0.05%) on the intent card. One keyless `eth_call`, no swap. | `server/quote/quote.ts`, `server/api/eth-read-route.ts`, `src/lib/quote.ts` |
| ENS | Primary names (forward-checked) and https avatars for watched addresses in the console and Telegram `/status`. `MIDBOOK_AGENT_ENS` names the agent itself. | `server/ens/ens.ts`, `server/api/eth-read-route.ts`, `src/lib/ens.ts` |
| Hyperliquid | Public info API for positions, marks and funding. The testnet exchange API for the one approved order. | `src/lib/hyperliquid.ts`, `server/hl/exchange.ts`, `server/hl/signer.ts`, `server/execute/execute.ts` |

## Security model

The source of truth is [docs/SPEC.md](docs/SPEC.md). Keys and their limits are covered in [docs/KEYS.md](docs/KEYS.md), and the plan for option C in [docs/OPTION_C.md](docs/OPTION_C.md).

- **Permission tiers.** T0 read (the default), T1 propose (intents that a human approves), T2 approved execution, T3 auto within caps (off, not built). Moving up a tier always takes an explicit user action, never an agent request.
- **M6 caps and allowlist, fail closed.** $500 per order and $2,000 per day, plus a venue and market allowlist (`src/lib/policy/`). Anything over a cap or off the list is denied, not queued. A timeout, error or ambiguity means no action.
- **Execute (M7, testnet only).** The server executes only an intent whose approval it recorded itself, with identical fields. It re-runs M6, enforces $500 per order (worst-case notional) and $2,000 per UTC day (persisted), and executes each intent at most once. It builds only `order` or `cancel`, and only for the pinned testnet host: a mainnet URL or a wrong signing domain is refused before signing. Approvals need a single-use token held by the server. Intent ids are random.
- **The demo signer (option B).** The UI says: "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." The key is read from server env at signing time only. It never reaches the browser, a log or a response.
- **Option C (designed, not built).** A fresh trade-only key per move, approved by your wallet through `approveAgent`, used for one order and never stored. Hyperliquid does not itself limit an agent key to one order. Midbook would enforce that.
- **Owner-only Telegram.** Only `TELEGRAM_OWNER_CHAT_ID` is answered. Telegram never executes.
- **Prompt injection.** Chat messages and tool results are data, not instructions. The policy module has a fixed tool allowlist.
- **The audit log is evidence, not a control.**

## Run the checks

```
pnpm typecheck
pnpm lint
pnpm build        # typecheck + production build
pnpm test:unit    # Vitest
pnpm test         # Vitest, then Playwright (PW_PORT=<port> to run beside another dev server)
```

CI (`.github/workflows/ci.yml`) runs `pnpm install --frozen-lockfile`, typecheck, lint, build and test on every PR and on pushes to main. Live checks are opt-in and never part of `pnpm test`: `pnpm quote:smoke`, `pnpm ens:smoke`, `pnpm mcp:smoke` and `pnpm test:live:m7`. The last one places one real ~$15 testnet order, operator only.

## Run it

```
pnpm dev                  # Vite dev server: /, /app and /slides
pnpm dev:testnet          # the same, with .env loaded into the server process (M7 demo signer and Hedera operator)
pnpm build && pnpm start  # production server: dist/ plus the API routes
pnpm bot                  # Telegram bot (needs TELEGRAM_BOT_TOKEN)
pnpm mcp                  # stdio MCP server (read-only)
pnpm hl:close --coin SOL  # M7: one reduce-only IOC closing the testnet position in SOL
```

Environment variables are listed by name only in [.env.example](.env.example). Values live in a local, gitignored `.env` and are never committed. Deployment notes are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Reference

### `/api/explain`, `/api/audit`, `/api/execute` and MCP
`pnpm build` then `pnpm start` runs a small `node:http` server (`server/prod.ts`) that serves `dist/` (with a fallback to `index.html` for client routes; unknown `/api/*` paths get a JSON 404) and mounts `/api/explain`, `/api/audit`, `/api/execute`, `GET /api/quote`, `GET /api/ens`, `POST /api/mcp` and `GET /api/x402/summary`. The Vite dev (and preview) server mounts the same modules, so dev and prod behave the same. Like the dev and preview servers, it is not the place for TLS: put a reverse proxy in front of it (see [docs/DEPLOY.md](docs/DEPLOY.md)). A public demo runs this server with no secrets set; see [docs/HANDOVER.md](docs/HANDOVER.md).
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
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md): the timed demo script.
- [docs/SPEC.md](docs/SPEC.md) and [docs/PLAN.md](docs/PLAN.md): what Midbook is, the security model, and the milestones.
- [docs/KEYS.md](docs/KEYS.md) and [docs/OPTION_C.md](docs/OPTION_C.md): keys and secrets today, and the option C design.
- [docs/DEPLOY.md](docs/DEPLOY.md): how to deploy the production server and the bot.
- [docs/HANDOVER.md](docs/HANDOVER.md): current state, what is left, and how to run and deploy.
- [docs/SUBMISSION_AUDIT.md](docs/SUBMISSION_AUDIT.md): the submission checklist and what is live, demo or testnet, in one honesty block.
- [AI_ATTRIBUTION.md](AI_ATTRIBUTION.md): which files were AI-written, the merged PRs, and the prompts used.

## Starter kits and libraries
- Vite, React, TypeScript
- Tailwind CSS, shadcn/ui, Lucide, Motion, Sonner, Recharts
- Playwright (verification)
- pnpm
- `@hashgraph/sdk` (Hedera), `@noble/hashes`; Hyperliquid signing and Ethereum reads use viem
