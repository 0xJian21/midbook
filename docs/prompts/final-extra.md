# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-extra` (branch `final-extra-win`, based on the latest origin/main `6ad4a2d`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-extra.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-extra && git clone -q /workspace/mb-final-extra /tmp/mbci-extra && cd /tmp/mbci-extra && git checkout -q final-extra-win && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/extra-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/extra/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/extra/pr-title.txt` (one line) and `/workspace/midbook-final-logs/extra/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: ONE EXTRA SMALL WIN

Read the issue drafts in `/workspace/midbook-final-logs/handover/issues/` (features and extra-* keys). Pick the single highest-value item that is small (about an hour), safe (no execution, signing, key, spend or server-key code), and visible in the demo. Implement it fully with tests. Say in pr-body.md which issue key it addresses and why you picked it. If nothing qualifies, write PARTIAL in status.md with the reason and make no code changes beyond the prompt commit.
