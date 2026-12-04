# Midbook

An agent for your whole on-chain portfolio.

## What and why
Midbook is an AI agent that watches and hedges solo Hyperliquid basis traders (spot long + perp short). It tracks hedge groups, hedge drift, funding, and liquidation distance, and drafts fixes that you approve. Telegram-first, with a web console and an MCP/x402 API. The agent's keys are trade-only and revocable, and anything over a cap waits for your approval.

Basis hedges break quietly and nobody watches them around the clock. Midbook does.

Built for the ETHGlobal "Agentic Markets" hackathon (partner tracks: Hedera, Uniswap, ENS).

## Status
Phase 0: M0 scaffold, M1 console, M2 hedge groups, and the M12 landing page at `/` (part 1). Phase 1 is read-only (public Hyperliquid data, no keys). See [docs/SPEC.md](docs/SPEC.md) and [docs/PLAN.md](docs/PLAN.md).

## Audit log
Plans, refusals, and decisions are written as small JSON messages to a Hedera Consensus Service topic on **testnet** and shown read-only in the console with HashScan links. Each draft, denial, approval and rejection posts one message, once (deduped in the browser and on the server). Posting is dev-server only (`POST /api/audit`, same-origin, 4 KB, draft events only) and the 25-post cap is per process. Setup: `.env.example` and `pnpm hcs:create-topic`.

## AI attribution
See [AI_ATTRIBUTION.md](AI_ATTRIBUTION.md) for which files were AI-written and the prompts used.

## Starter kits and libraries
- Vite, React, TypeScript
- Tailwind CSS, shadcn/ui, Lucide, Motion, Sonner, Recharts
- Playwright (verification)
- pnpm
