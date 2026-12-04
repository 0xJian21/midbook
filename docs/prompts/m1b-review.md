# M1b review prompt

Fresh-session code review (/code-review style) of the M1b watchlist work in this worktree. Review only `git diff f9fdcacf559430578a5a91e76ca61b272328a323..HEAD`. Look for:

- Missing data treated as $0 (partial sums presented as totals; failed/loading addresses coerced to 0; missing cumFunding treated as 0).
- Case-insensitive dedupe holes; invalid addresses accepted or persisted; localStorage schema that cannot round-trip tick state.
- Aggregation that M1c cannot reuse (UI mixed into the pure function, unstable keying, invented leverage/entry/liq).
- Wallet popups, signup, keys, or any write path to Hyperliquid.
- Hollow tests (assertions that cannot fail, mocks that hide the behaviour, missing reload persistence, tick/untick not actually changing totals).
- Broken existing /app?address= and /app?demo=1 behaviour.
- Secrets or env values in source, tests, or fixtures.

Fix REAL findings with a test first and small commits. Add an AI_ATTRIBUTION.md row for any new file and one row recording this review prompt. Run pnpm typecheck, lint, test:unit and pnpm exec playwright test at the end. Report findings fixed and findings left with reasons, plus test counts.
