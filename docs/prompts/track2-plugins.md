# Track 2 Plugins (connectors page), summarised

Task prompt given to Claude Code (Opus) by Jian's orchestrating Claude Code agent, Dec 5. Summarised; no secrets.

Work only in the `track2-plugins` worktree (branch based on `track2-console`). Read CLAUDE.md, docs/SPEC.md, docs/HANDOVER.md, docs/HANDOVER_V2.md (Positioning, Track 2 "Restore Plugins"), design/README.md (build Plugins new; show each connector's real status, no fake green), the brand tokens and the console/Kompose references.

1. `GET /api/connectors` (`server/api/connectors-route.ts`): a connector list whose status is computed server-side from env presence only (never values) plus static capabilities. Hyperliquid (read live and keyless; execute testnet only when the testnet signer is configured), Uniswap v3 quote and ENS (read-only, keyless public RPC or the server's own RPC), Hedera HCS (read live from the mirror for the topic; posting only with operator env; testnet only), MCP and x402 (read-only, no settlement), Telegram (configured when a token is set; runs as a separate process, so the page cannot prove it is running), OpenRouter (configured, or the rule-based fallback). Polymarket and News are "coming soon", each a one-entry change later. Mounted in the prod server and the Vite dev server like the other routes. Unit tests with fake env objects.
2. `src/Plugins.tsx` exporting `PluginsPage` (page content only; the chat console branch renders it at /app/plugins). Cards with icon or monogram, name, one line, capability chips, a status badge (icon + word, brand status colours) and a "Test" button making a real call through existing endpoints with the result inline (errors shown honestly). An "Add connector" dialog listing Polymarket, News and "More DEXs via MCP", explaining read-only first and a one-time key per action. A temporary `/app/plugins` route in src/App.tsx in its own commit.
3. Vitest for the route and helpers; Playwright `e2e/plugins.spec.ts` with mocked endpoints (statuses, Test success and error, dialog, 390px no overflow). typecheck, lint, build and test must pass.
4. Screenshots at 1440x900 and 390x844 outside the repo.
5. Add `GET /api/connectors` to the CLAUDE.md `pnpm start` route list.

Rules: small focused commits, AI_ATTRIBUTION.md rows in the same commit, never read .env or print env values, no keys, no orders, no new dependencies. Push the branch; do not open a PR or merge.
