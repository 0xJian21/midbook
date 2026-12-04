# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-feedback` (branch `final-feedback-fixes`, based on the latest origin/main `78bd351`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-feedback-guard.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-feedback-guard && git clone -q /workspace/mb-final-feedback /tmp/mbci-feedback-guard && cd /tmp/mbci-feedback-guard && git checkout -q final-feedback-fixes && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/feedback-guard-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/feedback/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/feedback/pr-title.txt` (one line) and `/workspace/midbook-final-logs/feedback/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: REBUILD #46 ON #33 AND GUARD GET /api/execute-preview

This is branch final-feedback-fixes (PR #46). PR #33 (branch m7-hardening, waiting for Jian's OK) adds a server-held approval token for /api/audit, plus a per-IP rate limit and a same-origin allowlist on /api/execute.
1. Run `git merge --no-ff origin/m7-hardening` (already fetched; do not fetch). Resolve conflicts properly (execute-route.ts, prod-server.ts, vite-plugin.ts, AI_ATTRIBUTION.md, tests). Keep #33's behavior exactly.
2. Guard `GET /api/execute-preview` with the same per-IP rate limit and same-origin allowlist. Reuse `rateLimit` and `clientIp` from server/explain-guard.ts and #33's origin check. Use its own counter, with an env override that follows #33's MIDBOOK_EXECUTE_RATE_* pattern. Both checks run before any upstream call. IMPORTANT: browsers do NOT send an Origin header on same-origin GET requests. Make the allowlist work for the real UI anyway, for example by accepting `Sec-Fetch-Site: same-origin`, switching the preview to POST, or a similar sound approach. Document the choice, and prove with a Playwright e2e (mocked upstream) that the real card still shows the live-price label.
3. Add a short-TTL in-memory price cache (for example 5 s per market), with in-flight request dedupe and a bounded size, so repeated or concurrent previews hit Hyperliquid testnet at most once per TTL. /api/execute keeps fetching fresh prices: do not change execution sizing, the caps, signing, approvals, or /api/execute behavior.
4. Tests: 403 (foreign or missing origin signal), 429 after the limit, a cache hit making no second upstream call (mocked), TTL expiry, and in-flight dedupe. Everything mocked; no network.
5. If the UI changed, save one screenshot of the intent card to /workspace/midbook-final-shots/feedback-guard-1440.png.
Then update /workspace/midbook-final-logs/feedback/pr-body.md to describe the whole PR, now based on m7-hardening. Say the PR base is being retargeted to m7-hardening, so it depends on #33 and must merge after it.
