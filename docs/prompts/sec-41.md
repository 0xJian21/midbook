Worktree /Users/jianwei/dev/midbook-wt/sec-41, branch `sec-41` (from origin/main). Issue #41. PR #33 (m7-hardening: server-held single-use approval token, execute origin allowlist and rate limit) is already merged into main.

Read CLAUDE.md, docs/SPEC.md (security model) and docs/PLAN.md M7 first.

Task: address interrogate findings 3 and 4 that remain open:
- Finding 3, intent-id squatting: intent ids are guessable (`HYPE-<ms>`); the first poster of a `drafted` event gets the single-use approval token, so an attacker can take it first and the victim's approval is refused. Denial of approval on testnet only.
- Finding 4: a lost or expired token (10 min TTL) strands the intent, because a duplicate drafted post never re-issues it.
Smallest fix preferred: make intent ids unguessable (crypto-random suffix) and re-issue the token for a duplicate drafted post only when the caller presents the same per-intent secret the first drafted post returned (or an equivalent equally small design). If that grows past a small diff, document both as accepted testnet-only limits in docs/SPEC.md and docs/PLAN.md instead. Add one regression test per finding (server/api/audit-route.test.ts or nearby). Mocked fetch, generated keys only; never call Hyperliquid, Hedera or any network; never read or print env values; there is no .env and you must not create one.
Also: update any stale "execute has no origin allowlist or per-IP limit" lines in docs/DEPLOY.md and README.md, replace PLAN M7's stale "Open (interrogate finding ...)" lines with the new state, add AI_ATTRIBUTION.md rows for new files and a prompt file under docs/prompts/ recording this task (with its attribution row).

Rules: simple code, fix root causes, no try/catch that hides bugs. Small focused commits, one logical change each, no trailers. Verify with pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && CI=1 PW_PORT=5201 pnpm test, then `git checkout -- docs/screenshots`. Push the branch and open a PR against main (summary, test plan, "Closes #41"); do not merge.
