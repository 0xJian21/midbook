# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-deploy` (branch `final-deploy-prep`, based on the latest origin/main `6ad4a2d`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-deploy.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-deploy && git clone -q /workspace/mb-final-deploy /tmp/mbci-deploy && cd /tmp/mbci-deploy && git checkout -q final-deploy-prep && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/deploy-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/deploy/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/deploy/pr-title.txt` (one line) and `/workspace/midbook-final-logs/deploy/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: DEPLOY PREP (no actual deploy)

Make the production deploy in docs/DEPLOY.md copy-paste ready for a VPS running the prod Node server (`pnpm build && pnpm start`, node:http server mounting /api/explain, /api/audit, /api/execute, /api/mcp; env MIDBOOK_SERVER_HOST/PORT/DIST_DIR, MIDBOOK_TRUST_PROXY, MIDBOOK_ETH_RPC_URL, MIDBOOK_AGENT_ENS and the others the code reads). Add files under `deploy/` (or wherever DEPLOY.md implies):
- a systemd unit (and optionally a pm2 ecosystem file) running as a non-root user, with EnvironmentFile, restart policy, and binding to 127.0.0.1;
- an nginx site config (TLS via certbot placeholders, proxy to the Node port, X-Forwarded-For set, so the server runs with MIDBOOK_TRUST_PROXY=1 since nginx is the only hop), plus sensible request size and timeouts;
- an env template (`deploy/midbook.env.example`) with every env var NAME the server and Telegram bot read, grouped and commented, values empty or obvious placeholders, testnet defaults only, and a note that secrets never go in git;
- optionally a Telegram bot unit if the bot runs on the VPS.
Update docs/DEPLOY.md with exact numbered copy-paste steps: user, clone, pnpm, build, env, systemd, nginx, certbot, smoke tests with curl (expected status codes, including 403 for a foreign Origin), update and rollback. Add a small test or script check only if it's cheap and meaningful (for example a test that the env template lists every env var the server reads). NO actual deploy, no SSH, no VPS access, no real keys, no real domains (use placeholders like midbook.example.com).
