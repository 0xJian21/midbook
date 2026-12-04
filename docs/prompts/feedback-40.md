# Issue #40 follow-ups (items 2 to 8)

You work in the Midbook repo, in the git worktree /Users/jianwei/dev/midbook-wt/feedback-40 (branch feedback-40, based on origin/main). Work ONLY in that directory; use absolute paths or `git -C`. Other agents work in sibling worktrees at the same time; never touch them or /Users/jianwei/dev/midbook.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md M7, docs/DEMO_SCRIPT.md, and issue #40 (`gh issue view 40`). Item 1 of #40 (preview at live testnet price) is ALREADY MERGED (PR #46, src/lib/executionPreview.ts, GET /api/execute-preview). Do the rest:
- Item 2: the "Dev only: state new intents at a fixed notional (USD)" field exists only on the dev server, so a deployed site with the testnet signer could never demo an execute (full-drift intents exceed the $500 cap). Make the smallest change so the fixed-notional control is available wherever execute can actually run (e.g. shown when the server reports execute configured, or always, labelled "testnet order size", still M6-checked and capped). Pick the simplest honest option, explain the choice in the PR. Playwright test for the card text, unit test where logic changes.
- Items 3, 4, 6: presenter notes in docs/DEMO_SCRIPT.md (close is CLI-only via `pnpm hl:close --coin SOL`; option C not built, option B demo signer; approvals live in process memory, so do not restart the server between Approve and Execute).
- Item 7: docs/DEPLOY.md must say run `pnpm install --frozen-lockfile` after every update before restarting (check what's already there; fix gaps only). If a bot supervisor script is in the repo, make it reinstall when HEAD changes; if not, say so in the PR.
- Items 5 and 8: either a test or a one-line accepted-limit note each in docs/PLAN.md M7.
Testnet/mocked only: never place orders, never call Hyperliquid/Hedera live, never read or print env values; there is no .env and you must not create one. Do not run pnpm test:live:m7.
Add AI_ATTRIBUTION.md rows for new files and a prompt file under docs/prompts/ for this task (with its row).

Rules:
- Simple code, fix root causes, no try/catch that hides bugs. Small focused commits, one logical change each.
- Commit as 0xJian21. No trailers of any kind.
- Verify: pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && CI=1 PW_PORT=5202 pnpm test. Then `git checkout -- docs/screenshots` unless intended.
- Push (git push -u origin feedback-40) and open a PR against main. Body: summary, test plan, "Closes #40". No session links. Do NOT merge.
- Final report: PR URL, what changed, exact test counts, open items / decisions for Jian.
