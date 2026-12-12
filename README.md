# Midbook

**An agent for your whole on-chain portfolio.**

You connect wallets and venues. Midbook reads them, explains in plain words what changed, and drafts every action as an intent. A policy checks each intent against spend caps and an allowlist, and nothing moves until you approve that one intent with a single-use approval. Every step is written to a Hedera testnet audit log.

Venues are connectors. Hyperliquid is the first one, and the only one that executes (on **testnet**). Beside it: a Uniswap price check, ENS names, Hedera HCS, MCP and x402 for other agents, a Telegram bot, a read-only Polymarket preview, and news RSS feeds. The first strategy Midbook watches is the Hyperliquid basis trade (spot long + perp short): it tracks drift, funding and liquidation distance, and states the fix when a hedge drifts.

Built from scratch for the ETHGlobal "Agentic Markets" hackathon (Dec 4 to Dec 7, 2026) by one builder, Jian Wei ([0xJian21](https://github.com/0xJian21)).

**What runs today, in one line:** reads are live and keyless; an approved intent becomes one IOC order on Hyperliquid **testnet**, signed by a labelled demo signer (option B, the server's testnet API wallet); mainnet is blocked in code; Polymarket is suggestions only; a per-move key approved by your own wallet (option C) is designed but not built.

## Try it

Live demo: **https://midbook-beige.vercel.app** (Vercel; Hyperliquid testnet orders only, read-only everywhere else).

Or run it locally:

```
pnpm install
pnpm dev
```

Then open:

| URL | What you see |
| --- | --- |
| `http://localhost:5173/` | The landing, which is also the presentation: hero with an integrations strip, then `#connect`, `#ask`, `#approve`, `#news`, `#signals`, `#hedge`, `#trust`. PageDown, Space and the arrow keys step through them; on large screens it snaps section by section. |
| `http://localhost:5173/app` | The chat. Paste any public Hyperliquid address (`0x…`) and the agent reads it, shows what it checked as tool cards, explains the drift and offers the fix as an intent. The sidebar keeps a chat history and collapses to icons. The **News · Polymarket** button (top right) opens a panel of live stories and markets: drag one into the chat, or press +. |
| `http://localhost:5173/app?demo=1` | The same chat on an invented demo portfolio, labelled "Demo data". Needs no keys and no env. |
| **Connect wallet** (sidebar) | Sign-in by signing a nonce with an injected wallet (no gas, no database). Chats, the wallet cluster and hedge links are then kept in this browser per wallet. With no wallet you are in demo mode. |
| `/app/portfolio` | Portfolio v2: total value with platform-type and venue filters, positions grouped by platform; a named wallet cluster (addresses or ENS names, ticked to count); the **Link map** (drag a spot bubble onto a perp or a Polymarket market to link a hedge pair, with net exposure and drift); **Analyse portfolio** (concentration, unhedged exposure, drift, funding, and suggested intents to accept, reject or adjust). The table view, snapshot and audit log are below. |
| `/app/prediction` | **Hedge in prediction market**: a BTC-first market view with Long / Short, live Polymarket odds cards, and one line on when the hedge pays; then the payoff chart. The perp leg runs on testnet through the same approval; the Polymarket leg is a preview. |
| `/app/plugins`, `/app/strategies` | Modals over the chat: every connector with its real status and a **Test** button that makes a live call; the strategies with a step diagram. |
| `/app/settings` | Permissions: per-order and per-day caps, allowed coins, the drift threshold and the approval mode. They can only tighten the server's own caps. |

In the chat, try: "explain", "fix it", "What's trending on Polymarket?", "hedge with a prediction market", "How do approvals work?". The paperclip in the composer attaches a news story that the agent then cites.

**Hosted demo:** the link is in the submission form. It runs from the builder's Mac behind a Cloudflare quick tunnel, so the URL changes on restart and is not in this file. It has no server secrets: Explain is rule-based, the audit log can be read but new events are not posted, and Execute is not offered.

**Video:** linked from the submission form. The timed script is [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).

## What is real, demo, testnet or preview

| | Where | Status |
| --- | --- | --- |
| Positions, hedge groups, drift, funding, liquidation distance, snapshot, watchlist | Chat tool cards, Portfolio, Telegram `/status` | **Real**: the public Hyperliquid info API, no keys. `/app?demo=1` swaps in invented figures, labelled "Demo data". |
| Explain (what's off, why it matters, safe to ignore) | Chat, Portfolio, Telegram `/explain` | **Real**. Rule-based by default. Uses an LLM through OpenRouter if `OPENROUTER_API_KEY` is set, and accepts its reply only if it cites the group's own numbers. |
| Intents, M6 caps and allowlist, approve and reject | Chat intent card, prediction page, Telegram buttons | **Real**. Approving records a decision only. An intent over a cap gets no Approve button. |
| Execute | Chat, prediction page (perp leg) | **Hyperliquid testnet only.** One IOC order after Approve and a second Confirm, signed by the labelled demo signer (option B). It ran live on Dec 4 (testnet order 66472463345, audit seq 15 to 17). Mainnet is blocked in code. |
| Audit log | Chat ("View on HashScan"), Portfolio, HashScan | **Hedera testnet.** Topic [0.0.11719294](https://hashscan.io/testnet/topic/0.0.11719294). |
| News sources | Chat paperclip, source chips, intent "why" | **Real and read-only**: public RSS from CoinDesk, The Block, Decrypt and Cointelegraph, no key. Story text is treated as data and only quoted. |
| Polymarket trends and suggestions | Chat "Signals" card, the News · Polymarket panel, the prediction page and Link map | **Preview.** Live markets from the public Gamma API (no key), turned into suggestions marked "Preview · not executable". Polymarket is mainnet-only, so Midbook never places an order there. |
| Uniswap price check, ENS names | Intent card, Portfolio, Telegram `/status` | **Real and read-only**, on Ethereum mainnet `eth_call`s. Nothing is signed or swapped. |
| MCP, x402 | `pnpm mcp`, `POST /api/mcp`, `GET /api/x402/summary` | **Real and read-only.** The x402 gate always answers 402, and no payment is ever settled. |
| Landing figures | `/` | **Illustrations** of the UI, not live data. |

**Not built:** option C (a per-move key approved by your own wallet), a wallet signature per trade (the wallet only signs in), any Polymarket order, x402 settlement, mainnet trading, a close-position action in the console (closing is the CLI `pnpm hl:close`), stating an intent from Telegram, and adding a connector from the UI (the "Add connector" card lists what is planned). See [docs/OPTION_C.md](docs/OPTION_C.md).

## Sponsor integrations

| Sponsor | What Midbook does with it | Code | Tests |
| --- | --- | --- | --- |
| Hedera | Consensus Service audit topic on testnet. Intents, denials, approvals, rejections and testnet executions are posted as closed-field messages. The console reads them back from the public mirror node, with HashScan links. Only one topic create and audit messages are sent. No HBAR is transferred. | `server/hcs/` (`service.ts`, `mirror.ts`, `sdk-client.ts`), `server/api/audit-route.ts`, `src/lib/audit/`, `src/AuditLog.tsx`, `hcs.config.json` | `server/hcs/*.test.ts`, `server/api/audit-route.test.ts`, `e2e/audit.spec.ts`, `e2e/audit-events.spec.ts` |
| Uniswap | A read-only v3 QuoterV2 price check for the ETH spot leg (WETH/USDC 0.05%) on the intent card and the Plugins Test. One keyless `eth_call`, no swap. | `server/quote/quote.ts`, `server/api/eth-read-route.ts`, `src/lib/quote.ts` | `server/quote/*.test.ts`, `e2e/quote.spec.ts`, `e2e/prod-eth-read.spec.ts` |
| ENS | Primary names (forward-checked) and https avatars for watched addresses in the console and Telegram `/status`. `MIDBOOK_AGENT_ENS` names the agent itself. | `server/ens/ens.ts`, `server/api/eth-read-route.ts`, `src/lib/ens.ts` | `server/ens/*.test.ts`, `e2e/ens.spec.ts` |
| Hyperliquid | Public info API for positions, marks and funding. The testnet exchange API for the one approved order. | `src/lib/hyperliquid.ts`, `server/hl/exchange.ts`, `server/hl/signer.ts`, `server/execute/execute.ts`, `server/api/execute-route.ts` | `server/hl/*.test.ts`, `server/execute/*.test.ts`, `server/api/execute-route.test.ts`, `e2e/execute.spec.ts`, `e2e/chat.spec.ts` |

Other connectors, all read-only:

| Connector | Code |
| --- | --- |
| Polymarket (Gamma API, preview) | `server/polymarket/gamma.ts`, `server/api/polymarket-route.ts`, `src/lib/signals/polymarket.ts`, `src/lib/signals/suggest.ts`, `src/SuggestionCards.tsx`, `src/lib/predictionHedge.ts`, `src/PredictionHedge.tsx` |
| News (RSS) | `server/news/`, `server/api/news-route.ts`, `src/lib/signals/news.ts`, `src/lib/signals/attach.ts`, `src/lib/signals/cite.ts`, `src/AttachSource.tsx` |
| MCP and x402 | `server/mcp/` |
| Telegram | `server/telegram/` |
| Connector list (Plugins) | `server/api/connectors-route.ts`, `src/lib/connectors.ts`, `src/Plugins.tsx` |

## Uniswap integration

Midbook reads Uniswap v3 on Ethereum with plain `eth_call`s (no key, no subgraph) and hedges an LP's ETH with a
Hyperliquid perp short. Nothing swaps.

| What | File and lines |
| --- | --- |
| Read a wallet's v3 LP positions: NonfungiblePositionManager `balanceOf` → `tokenOfOwnerByIndex` → `positions`, Factory `getPool`, pool `slot0`, owed fees by a static `collect` as the owner | [`server/defi/defi.ts:85-165`](server/defi/defi.ts) (`readLpPositions`), amounts from liquidity at [`server/defi/defi.ts:79-83`](server/defi/defi.ts) |
| Serve them at `GET /api/defi/lp?address=` with the origin guard and rate limit | [`server/api/eth-read-route.ts`](server/api/eth-read-route.ts) |
| Orient the pair, compute the LP's delta (the ETH it is long), range and IL vs HODL | [`src/lib/lp.ts:49-122`](src/lib/lp.ts) (`orient`, `ilVsHodl`) |
| Explain the hedge in dollars and state the perp short as a testnet intent | [`src/LpPage.tsx:166-214`](src/LpPage.tsx) (explainer), [`src/LpPage.tsx:289-414`](src/LpPage.tsx) (hedge) |
| v3 QuoterV2 spot check on ETH intents | [`server/quote/quote.ts`](server/quote/quote.ts) |

Developer feedback on building this: [FEEDBACK.md](FEEDBACK.md).

## ENS

The agent has its own name, `midbook.eth` on Sepolia, read live from its resolver (`server/ens/ens.ts`,
`agentIdentity`; `GET /api/ens?agent=1`). Nothing about it is hard-coded: the name comes from `MIDBOOK_AGENT_ENS`, and
the app shows it only when it resolves.

- **Identity.** The sidebar chip and every Hedera receipt ("Signed off by midbook.eth") name the agent that stated,
  had approved and executed a move, so a receipt can be tied to an agent anyone can look up.
- **Discoverability.** The name's text records (`description`, `url`, `hedera-topic`, `permissions`) are the agent's
  card, shown in Settings → Agent. Another agent or a marketplace can read what Midbook does, where its audit log is
  and what it may do, straight from the name. Values to publish: [docs/ENS_RECORDS.md](docs/ENS_RECORDS.md).
- **Planned.** A subname per user (`alice.midbook.eth`) as that user's agent ID, with the same records, so each
  user's agent can be listed in an agent marketplace by its name.
- Wallets can be added by ENS name, and watched addresses show their primary names and avatars.

## Security model

The source of truth is [docs/SPEC.md](docs/SPEC.md). Keys and their limits are covered in [docs/KEYS.md](docs/KEYS.md), and the plan for option C in [docs/OPTION_C.md](docs/OPTION_C.md).

- **Read-only by default, never custody.** Midbook reads public data and never asks for a seed phrase or private key; a chat message asking for one is refused. It only ever builds `order` and `cancel` actions, so it cannot withdraw.
- **Every action is an intent you approve once.** Approving an allowed intent uses a single-use approval token from the server: bound to that one intent's fields, expiring after 10 minutes (only its holder can renew it), spent on use. It stops forged approvals; it does not prove a human (a script in the same page could click through).
- **M6 caps and allowlist, fail closed.** $500 per order and $2,000 per day, plus a venue and market allowlist (`src/lib/policy/`). Anything over a cap or off the list is denied, not queued. A timeout, error or ambiguity means no action.
- **Execute (M7, testnet only).** The server executes only an intent whose approval it recorded itself, with identical fields. It re-runs M6, enforces the caps on worst-case notional (the day cap persisted), and executes each intent at most once. A mainnet URL or a wrong signing domain is refused before signing.
- **Who signs today (option B).** The UI says: "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." The key is read from server env at signing time only and never reaches the browser, a log or a response.
- **Option C (designed, not built).** A fresh trade-only key per move, approved by your wallet through `approveAgent`, used for one order and never stored.
- **Preview connectors cannot act.** Polymarket suggestions have no approve or execute control. News and Polymarket text is untrusted data: shown as plain text, never followed as an instruction.
- **Server routes are guarded.** Explain, execute, execute-preview, quote, ENS, Polymarket and news check the origin allowlist and a per-IP rate limit before any upstream call; MCP has a per-IP limit. The news routes fetch only from the four outlets' hosts.
- **Owner-only Telegram.** Only `TELEGRAM_OWNER_CHAT_ID` is answered. Telegram never executes.
- **The audit log is evidence, not a control.** No quantum-resistant or AI-proof claims are made.

## Run the checks

```
pnpm typecheck
pnpm lint
pnpm build        # typecheck + production build
pnpm test:unit    # Vitest
pnpm test         # Vitest, then Playwright (PW_PORT=<port> to run beside another dev server)
```

CI (`.github/workflows/ci.yml`) runs `pnpm install --frozen-lockfile`, typecheck, lint, build and test on every PR and on pushes to main. Last fresh-clone run (Dec 5, 2026, branch `track6-submission`): lint 0 errors, Vitest 1419 tests in 75 files, Playwright 138, all passing; see [docs/SUBMISSION_AUDIT.md](docs/SUBMISSION_AUDIT.md). Live checks are opt-in and never part of `pnpm test`: `pnpm quote:smoke`, `pnpm ens:smoke`, `pnpm mcp:smoke` and `pnpm test:live:m7`. The last one places one real ~$15 testnet order, operator only.

## Run it

```
pnpm dev                  # Vite dev server: / (landing) and /app (console); /slides redirects to /
pnpm dev:testnet          # the same, with .env loaded into the server process (M7 demo signer and Hedera operator)
pnpm build && pnpm start  # production server: dist/ plus the API routes
pnpm bot                  # Telegram bot (needs TELEGRAM_BOT_TOKEN)
pnpm mcp                  # stdio MCP server (read-only)
pnpm hl:close --coin SOL  # M7: one reduce-only IOC closing the testnet position in SOL
```

Environment variables are listed by name only in [.env.example](.env.example). Values live in a local, gitignored `.env` and are never committed. Deployment notes are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Reference

### `/api/explain`, `/api/audit`, `/api/execute` and MCP
`pnpm build` then `pnpm start` runs a small `node:http` server (`server/prod.ts`) that serves `dist/` (with a fallback to `index.html` for client routes; unknown `/api/*` paths get a JSON 404) and mounts `/api/explain`, `/api/audit`, `/api/execute`, `/api/execute-preview`, `GET /api/quote`, `GET /api/ens`, `GET /api/polymarket/trending`, `GET /api/news/feed`, `GET /api/news/article`, `POST /api/mcp`, `GET /api/x402/summary` and `GET /api/connectors`. The Vite dev (and preview) server mounts the same modules, so dev and prod behave the same. Like the dev and preview servers, it is not the place for TLS: put a reverse proxy in front of it (see [docs/DEPLOY.md](docs/DEPLOY.md)). A public demo runs this server with no secrets set; see [docs/HANDOVER.md](docs/HANDOVER.md).
- Env: `MIDBOOK_SERVER_HOST` (default `127.0.0.1`), `MIDBOOK_SERVER_PORT` (default `3000`; invalid or out-of-range uses the default), `MIDBOOK_DIST_DIR` (default `./dist`). The server needs a full `pnpm install` (it runs through `tsx`) and refuses to start without `dist/index.html`.
- `/api/explain` has an origin allowlist and a per-IP rate limit (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`). The limiter keys on the socket address; set `MIDBOOK_TRUST_PROXY=1` only behind a proxy such as nginx that appends the real client IP, and it then keys on the rightmost `X-Forwarded-For` hop. `POST /api/mcp` has the same per-IP limit (its own counter, the same `MIDBOOK_EXPLAIN_RATE_*` settings and `MIDBOOK_TRUST_PROXY` behaviour). Without `OPENROUTER_API_KEY`, Explain returns the rule-based text.
- Every response carries `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, a `frame-ancestors 'none'` CSP and a `Permissions-Policy` (`server/security-headers.ts`; on Vercel the same set is added by the build routes). See `docs/SECURITY_AUDIT.md`.
- `POST /api/chat` caps model tokens per chat session (`MIDBOOK_CHAT_SESSION_TOKENS`, default 40,000) and per IP per UTC day across sessions (`MIDBOOK_CHAT_IP_TOKENS`, default 200,000); the budget is reserved before the model runs.
- `/api/audit` GET lists the topic's events. POST is same-origin, 4 KB, draft events only, with a 25-post cap per process. A `drafted` intent that M6 allows gets a random single-use approval token in that POST's reply (held in server memory, 10 minutes, at most 500 live, bound to the intent's id and fields); an `approved` event must send it in the `x-midbook-approval` header or it is refused with 403 `approval_token_required` or `approval_token_invalid` and nothing is posted. A denied intent gets no token, and a rejection invalidates it. Intent ids end in a random suffix, so nobody can post an intent's drafted event before the console does and take its token. A token past its 10 minutes is renewed by re-posting the drafted event with it in the header (the console does this once when an approval is refused); the old token then stops working, and the event id alone gets nothing. The token is never in GET, logs, errors or the HCS message, and the browser keeps it in memory only (after a reload the intent must be stated again). This stops blind forged approvals and approvals of intents never stated through this server; it does not prove a human, because a script running in the same page could still click through. The Telegram bot posts through the service in its own process and is unaffected: it is gated by the owner chat id check, not by this token. POST needs the Hedera operator env (see `.env.example`); without it (or with `MIDBOOK_AUDIT_OFFLINE=1`) POST answers 503 and the console shows that the event could not be recorded.
- `/api/execute` (M7, Hyperliquid testnet only) is mounted on the Vite dev server and on `pnpm start`. POST has the explain origin allowlist (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`) and a strict per-IP limit of its own (default 5 per 60 s, `MIDBOOK_EXECUTE_RATE_LIMIT` and `MIDBOOK_EXECUTE_RATE_WINDOW_MS`, same `MIDBOOK_TRUST_PROXY` keying; 403 or 429 with `Retry-After`, before the body is read), then the audit POST guards (same origin, JSON, 4 KB, fixed error codes). It only executes an intent whose approval this same server process recorded through `/api/audit`, so it needs the Hedera operator env too; a restart needs a fresh intent. It needs `HL_TESTNET_AGENT_KEY` in the server process env (`pnpm dev:testnet` loads `.env`); without it, it answers 503 `not_configured`. The production deploy leaves `HL_TESTNET_AGENT_KEY` unset unless Jian decides otherwise. With `MIDBOOK_AUDIT_OFFLINE=1` (Playwright) it never executes.
- `GET /api/execute-preview?market=SOL&side=sell&notional=15` (same two servers) is read-only: it reads the testnet mid and returns the size `/api/execute` would order for that notional, using the same sizing rule, so the intent card previews what execution will do. It needs no key. It has the same origin allowlist and a per-IP limit of its own (default 30 per 60 s, `MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT` and `MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS`; 403 or 429 before any Hyperliquid call). Browsers send no `Origin` on a same-origin GET, so a request with `Sec-Fetch-Site: same-origin` also passes; the header is set by the browser and a page on another site cannot forge it. The market read is cached for 5 s per market (at most 32), with concurrent previews sharing one read, so Hyperliquid testnet is hit at most once per 5 s per market; `/api/execute` always reads a fresh price. If it fails (or offline) the card falls back to the demo-mark size, labelled "demo price".

### Uniswap price check (M9, read-only)
The intent card shows a spot price check from one Uniswap v3 QuoterV2 `eth_call` on Ethereum (ETH via the WETH/USDC 0.05% pool; other underlyings say no pool is configured). It is not a swap: nothing is signed or sent. `/api/quote` is mounted on the Vite dev server (not preview) and the production server (`pnpm start`) through one route module (`server/api/eth-read-route.ts`), behind the explain origin allowlist and its own per-IP limit (see [docs/DEPLOY.md](docs/DEPLOY.md)). The call uses a keyless public RPC by default; `MIDBOOK_ETH_RPC_URL` (name only in `.env.example`) overrides it. Tests mock the endpoint; `pnpm quote:smoke` is an opt-in live check that quotes 1 WETH to USDC once and is never run by `pnpm test`.

### ENS identity (M10, read-only)
Read-only. Watchlist rows in the console and Telegram `/status` show an address's primary ENS name (and a small avatar in the console) when it resolves and still points back at that address; otherwise they show the short address. Set `MIDBOOK_AGENT_ENS` to show the agent's own ENS name in the console header and Telegram `/start`; unset keeps the "Midbook" label. Resolution is keyless `eth_call`s to the ENS Universal Resolver over the same public Ethereum RPC as the Uniswap quote (`MIDBOOK_ETH_RPC_URL` to override). In the console it is served by the `/api/ens` route on the Vite dev server (not `vite preview`) and the production server (`pnpm start`), through the same guarded route module as `/api/quote`. Only https avatar records are shown. `pnpm ens:smoke` is an opt-in live check (resolves vitalik.eth's address). The MCP server names itself `Midbook` or `Midbook (<name>)` when `MIDBOOK_AGENT_ENS` is set. `agentIdentity` remains available for a later resolved-name lookup.


### MCP and x402 (M11, read-only)
A small MCP server exposes two read-only tools: `group_summary` and `explain_group` (rule-based, no LLM key). They run on the demo portfolio or a public Hyperliquid address. Nothing is sent to the exchange, and state-intent is not in this demo because it would write. Run it as stdio with `pnpm mcp`, or `POST` JSON-RPC to `/api/mcp` on the Vite dev/preview and production servers. `GET /api/x402/summary` is the payment-required gate: it always answers HTTP 402 with an x402 v2 `PAYMENT-REQUIRED` header (and the same JSON in the body). `accepts` is empty on purpose: Midbook does not settle payments, and no wallet, facilitator, payee or API key is configured. A `PAYMENT-SIGNATURE` header does not change that. Tests mock I/O; `pnpm mcp:smoke` is an opt-in live check (lists tools, calls the demo group summary, and prints the 402).

### Signals: Polymarket trends and news sources (read-only)
`GET /api/polymarket/trending?underlyings=ETH,BTC,SOL,HYPE` reads open crypto markets from Polymarket's public Gamma API (no key), cached for 60 s, at most five per underlying. The chat matches them against the read positions and shows suggestion cards badged "Preview · not executable"; the Strategies template uses the same list for its prediction leg. `GET /api/news/feed?source=coindesk|theblock|decrypt|cointelegraph` reads that outlet's public RSS feed, and `GET /api/news/article?url=…` reads one https article on those outlets' hosts only (no redirect off the outlet, 1 MB and 8 s caps). Both have the explain origin allowlist (a same-origin browser GET passes via `Sec-Fetch-Site: same-origin`) and per-IP limits of their own (`MIDBOOK_POLYMARKET_RATE_LIMIT` and `MIDBOOK_POLYMARKET_RATE_WINDOW_MS`; `MIDBOOK_NEWS_RATE_LIMIT` and `MIDBOOK_NEWS_RATE_WINDOW_MS`; default 30 per 60 s), checked before any upstream call. Feed and article text is untrusted: it is shown as plain text and quoted in citations, never followed.

### Connectors (`GET /api/connectors`)
The Plugins page lists each connector with the status this server can actually support, computed from env **presence** only (no value, key or URL is returned). Each card's Test button makes a real call through an existing route (Hyperliquid mid, Polymarket top market, Uniswap quote, ENS name, Hedera topic, MCP tools, CoinDesk feed, the x402 402). Telegram and OpenRouter show configuration status only.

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
