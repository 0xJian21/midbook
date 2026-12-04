# Submission audit (issues #43 and #36), summarised

Task prompt given to Claude Code (Opus) by Jian's orchestrating Claude Code agent, Dec 5. Summarised; secret-handling rules kept verbatim in spirit.

Work only in the `submission-audit` worktree. Another agent owns README.md, docs/HANDOVER.md and docs/DEMO_SCRIPT.md: report findings about them, do not edit them. Read CLAUDE.md, AI_ATTRIBUTION.md and issues #43 and #36.

1. #43 audit:
   a. Compare `git ls-files` (minus screenshots and the lockfile) with AI_ATTRIBUTION.md. Add missing rows in a "Backfilled rows" section with the author from commit history; do not invent authorship.
   b. Grep the whole history for key-shaped strings (64-hex with 0x, OpenRouter keys, Telegram bot tokens, Ed25519 DER prefix; gitleaks if installed). Never print a match: report commit, file and whether it looks like a fixture. Check `.env` was never committed.
   c. Grep for quantum-proof, AI-proof and mainnet claims; check each sponsor claim in #43 (Hedera HCS, Uniswap, ENS, Hyperliquid, MCP/x402) against code and tests.
   d. History: first commit time against Dec 4 01:00 MYT, top 10 commits by lines changed (flag dumps), total commit count.
   e. Fresh clone of the public repo, then `pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && CI=1 pnpm test`; report exact counts.
2. #36: correct status lines in docs/PLAN.md, docs/SPEC.md and docs/KEYS.md that merged history or code contradicts. Change only what can be verified; keep real caveats. One commit.
3. Add `MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT` and `MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS` (built from a prefix in `server/api/execute-route.ts`) to both env templates, and make `server/env-template.test.ts` catch prefix-built names if simple.

Write the audit as docs/SUBMISSION_AUDIT.md: a short PASS/FAIL/TODO checklist per #43 item, what Jian must do on the form, and a draft honesty block. Add AI_ATTRIBUTION.md rows for new files and this prompt. Never read or print env or secret values. Verify with typecheck, lint, build and `CI=1 pnpm test`. Push the branch and open a PR (Closes #36, Refs #43); do not merge.
