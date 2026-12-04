# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-feedback` (branch `final-feedback-fixes`, based on the latest origin/main `6ad4a2d`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-feedback-cifix.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-feedback-cifix && git clone -q /workspace/mb-final-feedback /tmp/mbci-feedback-cifix && cd /tmp/mbci-feedback-cifix && git checkout -q final-feedback-fixes && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/feedback-cifix-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/feedback/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/feedback/pr-title.txt` (one line) and `/workspace/midbook-final-logs/feedback/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: FIX HOSTED CI

Hosted GitHub Actions CI failed on this branch. The failing log is at `/workspace/midbook-final-logs/feedback/ci-failed.log`. Find the root cause and fix it with the smallest correct change, then rerun local CI on a fresh clone. Don't weaken or skip tests. Update status.md, and append a short note to pr-body.md.
