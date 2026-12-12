# Midbook Track 1 (post-hackathon security sprint): shared rules

You are working in the git worktree `/workspace/mb-track1-exec` (branch `security-exec-hardening`, based on the latest origin/main `71f8e77`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`) and a Vercel handler (`server/vercel.ts`). The hackathon is over; this is a post-hackathon hardening sprint. Read CLAUDE.md first and respect it. Read docs/SPEC.md (security model), README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/track1-exec.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Opus), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed. Every new AI-written file gets its row in the same commit as the file.
- Commit as 0xJian21 (git config is already set in this worktree). Small focused commits, one logical change each. No Co-Authored-By or any other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values; never open .env files. Refer to env vars by NAME only. Testnet or mocked only. Never mainnet. Never place real or testnet orders (no `pnpm test:live:m7`, no `pnpm hl:close`, no hcs scripts). Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: fix root causes; small, readable diffs that follow existing patterns; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions. Do not overclaim in docs: only state what you verified.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-track1-exec && git clone -q /workspace/mb-track1-exec /tmp/mbci-track1-exec && cd /tmp/mbci-track1-exec && git checkout -q security-exec-hardening && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- Write `/workspace/mb-track1-logs/exec/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point (finished, left, next step). A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/mb-track1-logs/exec/pr-title.txt` (one line) and `/workspace/mb-track1-logs/exec/pr-body.md` (summary, findings table or link, what changed, how it was verified, whether it touches execution/signing/keys/spend limits, follow-ups; no secrets). Then print a short finish report.

## Task: execution-path hardening (PR B, isolated)

The audit in PR A (worktree `/workspace/mb-track1-sec`, file `docs/SECURITY_AUDIT.md`) left findings that touch the execution path. They are listed in `/workspace/mb-track1-logs/exec/exec-findings.md` (read it, and the matching rows in `/workspace/mb-track1-sec/docs/SECURITY_AUDIT.md`). This branch is off origin/main and does NOT contain SECURITY_AUDIT.md: do not add or edit that file here (it would conflict with PR A); reference the finding IDs in commit messages and the PR body instead.

1. Re-verify each finding against this branch's code. Drop any that are not real (say why in the PR body).
2. Fix each real one at the root, with the smallest diff, plus a Vitest behavior test (e.g. replayed or expired approval token rejected, cap/freeze enforced server-side, mainnet blocked). Never weaken an existing check. Never sign, never place orders, never read keys; tests must use mocks only.
3. Only touch the execution scope plus tests and the prompt/AI_ATTRIBUTION rows. No unrelated changes.
4. After the fixes, do an adversarial self-review of the full diff (as a hostile reviewer: replay, race, TOCTOU, bypass via other routes such as Telegram callbacks, MCP or the Vercel handler, cap math, error paths that skip checks) and save it to `/workspace/mb-track1-logs/exec/interrogate-self.md`. Fix anything High/Critical it finds.
5. Run local CI on a fresh clone until green. Then status, pr-title, pr-body (state clearly that it touches execution and needs pstack interrogate + Jian's explicit merge OK), finish report.
