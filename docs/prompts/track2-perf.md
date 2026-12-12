# Midbook Track 1 (post-hackathon security sprint): shared rules

You are working in the git worktree `/workspace/mb-track2-perf` (branch `perf-optimization`, based on the latest origin/main `71f8e77`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`) and a Vercel handler (`server/vercel.ts`). The hackathon is over; this is a post-hackathon hardening sprint. Read CLAUDE.md first and respect it. Read docs/SPEC.md (security model), README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/track2-perf.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed. Every new AI-written file gets its row in the same commit as the file.
- Commit as 0xJian21 (git config is already set in this worktree). Small focused commits, one logical change each. No Co-Authored-By or any other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values; never open .env files. Refer to env vars by NAME only. Testnet or mocked only. Never mainnet. Never place real or testnet orders (no `pnpm test:live:m7`, no `pnpm hl:close`, no hcs scripts). Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: fix root causes; small, readable diffs that follow existing patterns; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions. Do not overclaim in docs: only state what you verified.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-track2-perf && git clone -q /workspace/mb-track2-perf /tmp/mbci-track2-perf && cd /tmp/mbci-track2-perf && git checkout -q perf-optimization && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- Write `/workspace/mb-track1-logs/perf/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point (finished, left, next step). A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/mb-track1-logs/perf/pr-title.txt` (one line) and `/workspace/mb-track1-logs/perf/pr-body.md` (summary, findings table or link, what changed, how it was verified, whether it touches execution/signing/keys/spend limits, follow-ups; no secrets). Then print a short finish report.

## Task: performance optimization (Track 2), measured before and after

HARD BOUNDARY: do NOT modify `server/execute/`, `server/hl/`, `server/api/execute-route.ts`, `server/api/approval-tokens.ts`, the approval logic in `server/api/audit-route.ts`, anything that signs or handles keys, or the spend caps / freeze logic. If a bottleneck lives there, document it only.

1. Measure the baseline FIRST, on this branch before any change, and save exact numbers to `/workspace/mb-track1-logs/perf/baseline.md`:
   - `pnpm build`: every emitted JS/CSS chunk, raw and gzipped KB (compute gzip yourself, e.g. node zlib, if Vite's output is not enough). Work out the initial JS actually loaded on `/` (landing) and on `/app`: modulepreload + entry + statically imported chunks from dist/index.html and the import graph (or load each route on `pnpm build && pnpm start` with Playwright and sum the JS bytes transferred, which is better). Record both.
   - Cold start: eager top-level imports in `server/vercel.ts` / `server/prod-server.ts` (heavy SDKs such as @hashgraph/sdk, viem, MCP SDK, etc.). Measure the import time of the handler module (e.g. `node --import tsx -e` or the built vercel function, whichever the repo supports; median of 5 runs).
   - Upstream calls (HL info, Polymarket, News RSS, DeFi, ENS, Quote, CoinGecko, chat tools): list which lack a timeout (`AbortSignal.timeout`), in-flight dedupe, or a short-TTL cache.
   - Frontend: polling intervals and heavy renders around `@privy-io/react-auth`, `@xyflow/react`, `recharts`.
2. Optimize the highest-impact bottlenecks only, in small focused commits:
   - Route-level `React.lazy` / dynamic import so `/` and `/app` don't load heavy chunks they don't use on first paint (flow graph, charts, Privy/wallet modal if it can be deferred without breaking login). Keep a sensible Suspense fallback matching the existing style. Do not break deep links or any route.
   - Lazy-load heavy modules per route in the server handler only if it is safe and measurably helps cold start.
   - Add missing upstream timeouts, in-flight dedupe and short-TTL caches where clearly safe (read-only data). Test behavior (Vitest).
   - Memoization / polling fixes only where measurably helpful (e.g. polling while the tab is hidden).
   No speculative abstractions, no new dependencies unless clearly justified, no visual changes.
3. Measure after with the same method and write `/workspace/mb-track1-logs/perf/after.md` and a before/after table (raw + gzip KB per main/vendor/route chunk, initial JS for `/` and `/app`, cold-start ms, upstream changes). Put the table in the PR body. Take 1 or 2 Playwright screenshots of `/` and `/app` on the real built app (1440 wide) to `/workspace/midbook-final-shots/track2-*.png` to show nothing broke; stop any server you started.
4. Run local CI on a fresh clone until green. Then status, pr-title, pr-body (state that it does not touch execution/signing/keys/spend limits), finish report.
