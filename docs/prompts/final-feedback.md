# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-feedback` (branch `final-feedback-fixes`, based on the latest origin/main `6ad4a2d`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-feedback.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-feedback && git clone -q /workspace/mb-final-feedback /tmp/mbci-feedback && cd /tmp/mbci-feedback && git checkout -q final-feedback-fixes && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/feedback-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/feedback/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/feedback/pr-title.txt` (one line) and `/workspace/midbook-final-logs/feedback/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: FEEDBACK-LOOP FIXES from the 4:28 PM MYT Dec 4 testnet run

Known issue: the intent card preview shows a size based on the demo mark price, while execution on Hyperliquid testnet fills at the live price. Make the preview reflect the price execution will actually use (the live mid or mark when available, clearly labelled, falling back to the demo mark with a "demo price" label). Do NOT change execution sizing, the caps ($500 per order, $2,000 per day), the policy checks, signing, or the approval flow. Only change what the preview displays, and make sure what's previewed and what's executed agree. If they can't agree without touching the execution path, stop and write that up in status.md instead.
Then read `/workspace/midbook-m7-logs/` (live.txt, m7-merge-prod.md, pr-body.md, interrogate.md) and `/workspace/midbook-bot-logs/` for other small UI or UX issues that run surfaced, and fix the clearly safe ones (UI copy, labels, display rounding). List any you skip, with the reason, in pr-body.md. Add tests for the behavior. Take screenshots of the intent card.
