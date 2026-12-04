# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-handover` (branch `final-handover`, based on the latest origin/main `78bd351`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-handover-update2.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-handover-update2 && git clone -q /workspace/mb-final-handover /tmp/mbci-handover-update2 && cd /tmp/mbci-handover-update2 && git checkout -q final-handover && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/handover-update2-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/handover2/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/handover2/pr-title.txt` (one line) and `/workspace/midbook-final-logs/handover2/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: UPDATE HANDOVER (docs only)

Update docs/HANDOVER.md so it matches the current state:
- Merge order for review: main (78bd351, includes #45 deploy prep), then #44, then #48, then #47. Each branch already contains the previous one.
- #33 (m7-hardening) waits for Jian's explicit OK; nobody else merges it.
- #46 was rebuilt on m7-hardening, its base retargeted to m7-hardening, and it depends on #33 and merges after it. It now guards GET /api/execute-preview with the rate limit and origin allowlist and adds a short-TTL price cache.
- Review status: the #33 report is /workspace/midbook-m7-hardening-logs/interrogate.md (findings 3 and 4 still open, Low). The #46 report is /workspace/mb-final-feedback/interrogate.md; summarize its open findings. These paths are on Talos's box, so also copy the gist into HANDOVER.
- The resume point for each open item.
The results of this run are in /workspace/midbook-final-logs/results2.tsv, with status files under /workspace/midbook-final-logs/*/status.md.
Also write issue comment bodies, which the driver posts: /workspace/midbook-final-logs/handover2/issue-41.md (#33 hardening plus its dependency on #46: status, review, what Jian has to do) and /workspace/midbook-final-logs/handover2/issue-40.md (the feedback fixes in #46: status, review findings, resume point). No secrets.
