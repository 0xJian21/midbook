# Midbook

An agent for your whole on-chain portfolio.

## What and why
Midbook is an AI agent that watches and hedges solo Hyperliquid basis traders (spot long + perp short). It tracks hedge groups, hedge drift, funding, and liquidation distance, and drafts fixes that you approve. Telegram-first, with a web console and an MCP/x402 API. The agent's keys are trade-only and revocable, and anything over a cap waits for your approval.

Basis hedges break quietly and nobody watches them around the clock. Midbook does.

Built for the ETHGlobal "Agentic Markets" hackathon (partner tracks: Hedera, Uniswap, ENS).

## Status
Phase 0: M0 scaffold, M1 console, M2 hedge groups, and the M12 landing page at `/` (part 1). Phase 1 is read-only (public Hyperliquid data, no keys). See [docs/SPEC.md](docs/SPEC.md) and [docs/PLAN.md](docs/PLAN.md).

## Telegram bot
`pnpm bot` runs the Telegram bot (`server/telegram/`). It uses long polling, not a webhook, so it needs an always-on Node host. Run one poller only: `pnpm bot` holds an exclusive lock in the Node process itself (pid file plus `<lock>.sock`, re-checked every poll), dedupes updates by `update_id`, persists the getUpdates offset, and clears any webhook on startup. It is read-only: it answers `/status <address>`, alerts on drift, funding flips and liquidation distance, and posts drafts with Approve and Reject buttons. Approving only records the decision; nothing is sent to the exchange.

1. Create a bot with @BotFather and set `TELEGRAM_BOT_TOKEN` (server-side env only, never committed).
2. Run `pnpm bot` with no `TELEGRAM_OWNER_CHAT_ID`, message the bot, and read your chat id from the "Waiting for owner" log line.
3. Set `TELEGRAM_OWNER_CHAT_ID` to it and restart. Only that chat is accepted; every other chat is ignored.
4. Optional: `TELEGRAM_WATCH_ADDRESSES` (comma-separated) and `TELEGRAM_POLL_SECONDS` (default 60, minimum 15) turn on alerts.

## Audit log
Plans, refusals, and decisions are written as small JSON messages to a Hedera Consensus Service topic on **testnet** and shown read-only in the console with HashScan links. Each draft, denial, approval and rejection posts one message, once (deduped in the browser and on the server). Posting is dev-server only (`POST /api/audit`, same-origin, 4 KB, draft events only) and the 25-post cap is per process. Setup: `.env.example` and `pnpm hcs:create-topic`.

## AI attribution
See [AI_ATTRIBUTION.md](AI_ATTRIBUTION.md) for which files were AI-written and the prompts used.

## Starter kits and libraries
- Vite, React, TypeScript
- Tailwind CSS, shadcn/ui, Lucide, Motion, Sonner, Recharts
- Playwright (verification)
- pnpm
