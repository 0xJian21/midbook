# M1c review — fresh-session code review of the Portfolio snapshot

Fresh-session code review (/code-review style) of the M1c Portfolio snapshot work in `/workspace/midbook-m1c` (stacked on M1b). Review only `git diff b5c6a5f62ca738706deeb539152f6f8107f7afe3..HEAD`; read `docs/prompts/m1c.md` and `docs/prompts/m1c-layout.md` first for the spec. Look for:

- Missing data counted as $0: lending '—' summed as 0, a failed/loading history fetch giving a partial or zero Net PnL, gap days filled when a source is unavailable, APR with null/zero capital, per-strategy rows showing $0 instead of '—'.
- Sign errors: userFunding usdc positive = received (opposite of PerpPosition.cumFunding), fee positive = paid; double counting of builderFee; non-USDC fee tokens silently summed.
- Funding pagination: boundary duplicates, infinite loop, page cap, window clamping when userFills hits 2000 (partial window shown as complete).
- Day bucketing/timezone bugs (local-day helper used everywhere, weekly grouping Monday start, the >60-day 'Weekly' rule, tooltip date vs bar date disagreement).
- Spec drift vs Iris's spec: colours (no green/red except status chips), 11px caps label, 40px JetBrains Mono headline, bar rounding only outer end 2px, y-ticks, chart heights 160/120, tooltip exact strings, toggles and their placement at 1440 and 390, sidebar at 390, cut items really cut (no Slippage wording anywhere, no 24H/3M/6M/1Y).
- Wallet tick filter: totals, chart and rows really all follow the ticked subset (use aggregatePortfolios + the history aggregate); M1b behaviour regressions (dedupe, persistence, failed address, ?address=, demo makes zero info API calls).
- Any write path, wallet popup, key, or call to the 'portfolio' or borrowLendUserState endpoints; secrets in source/tests/fixtures; imports of server/ from src/.
- Hollow tests: assertions that cannot fail, mocks hiding behaviour, charts not actually rendered in Playwright, tolerant selectors.
- The HedgeGroups change must stay local to the actions cell (Explain testids/behaviour intact).

Fix REAL findings with a test first and small commits (author is already 0xJian21; no Co-Authored-By, no empty commits, no push, no rebase, no main). Save this review prompt at docs/prompts/m1c-review.md and add an AI_ATTRIBUTION.md row for it and for any new file. Run pnpm typecheck, lint, build, test:unit and (after making sure ss -ltn | grep 5173 is empty) CI=1 pnpm exec playwright test at the end. Report findings fixed and findings left with reasons, plus test counts.
