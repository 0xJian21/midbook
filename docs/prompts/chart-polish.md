You are polishing Midbook's Snapshot charts in the git worktree at /workspace/midbook-chart-polish, branch `chart-polish` (from origin/main, dc3b421, which already includes the M1b watchlist and M1c snapshot). This is a small, targeted change. Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on main, never rebase or force-push, never set or use any API key or token, never read, print or echo any secret value. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/chart-polish.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, and the current chart code first (`src/lib/history.ts`, `src/lib/history.test.ts`, `src/Snapshot.tsx`, `e2e/snapshot.spec.ts`). Follow the attribution rules. Subtract before adding. No new abstractions, no new files unless a test file already exists to extend, no restyling, no colour or typography changes. Iris owns design: do not restyle anything else. Do not change fetch logic, policy, Telegram, audit, or unrelated docs.

The three visible fixes, and only these:

## 1. No y-axis tick label may collide or overlap with the $0 reference line or label

`yTicks` currently always returns three values including 0 (or `[0]` when everything is 0). `Chart` in `src/Snapshot.tsx` forces `interval={0}` so Recharts will not drop the $0 tick, and it also derives the y-domain from the tick list.

That causes a real collision on the 30D Daily chart for the ONE fixture (min −$15.40, max +$2.00): $2.00 sits about 11.5% of the domain away from $0, which overlaps the $0 label on a 120–160px chart. The existing e2e test `the Daily chart labels the $0 baseline as $0` currently expects all three labels (`−$15.40`, `$0`, `$2.00`); update it.

Fix in the tick/domain helpers, not with CSS:

- Keep the true 0 tick whenever 0 is in the domain.
- Skip (do not emit) a non-zero tick that is too close to 0, as a fraction of the y-domain span (min..max including 0). Put the fraction in a named constant. Use 15% of the span: that skips +$2.00 on the ONE 30D Daily chart and still keeps a half-tick that is 50% away.
- Also skip a non-zero tick whose `tickLabel` text is the same as the zero label (`$0` or `0%`).
- The plotted domain must still include the data min and max (and 0). If a tick at min or max is skipped, do not shrink the domain to the remaining ticks or the series will clip. If `Chart` currently sets `domain` from the tick list alone, derive domain from the values (including 0) and use `yTicks` only for the tick marks.

Add unit tests that lock this behaviour (close-to-zero skipped, far ticks kept, all-zero still `[0]`, mixed-sign, same-label-as-zero skipped, and that the intended domain still covers the skipped extreme).

## 2. Always label the final x-axis day

`Chart` currently uses `interval={every - 1}` on `XAxis`. That keeps a regular cadence (about every 3 days at 1440, every 7 days at 390 on 30D) but drops the last day when `(length - 1)` is not a multiple of `every`. On the pinned-clock 30D series (Dec 1..Dec 30) the last visible label is Dec 28, not Dec 30.

Add a small pure helper next to the other history helpers (for example `xTickLabels(labels, every)`) that keeps the existing cadence and always appends the last label if it is missing. Pass those labels as the `XAxis` `ticks`. No new charting library, no restyle.

Update the 390px e2e that currently expects 5 x-axis labels on 30D Daily ("labels sit on every 7th day: 5 labels for 30 days") so it still checks the cadence and also asserts the final day is labelled. Add a unit test that a 30-length label list with `every = 3` and `every = 7` includes the last label.

## 3. The All range starts at the earliest event across the ticked addresses

`rangeDays` already starts All at `h.firstDay`, and `aggregateHistories` already takes the earliest `firstDay` (clamped to the shared window). Do not invent a new window rule.

Lock it with unit tests:

- A young account whose first event is days after `windowStart` has All `dailyPoints` starting on that first event day, with no empty days before it, and not a fixed 365-day leading pad.
- Two histories with different `firstDay`s, aggregated, have All `dailyPoints` starting on the earlier of the two first event days, with no day before that. This is "across the ticked addresses".

If that behaviour already holds, do not change it; just add the tests. If a real bug is present (All padded from `windowStart` or `rangeStart`, or aggregate starting at the later firstDay), fix the root cause in the existing helpers.

## Tests and verification

- Unit tests for the tick and domain logic and for the All-range start, in `src/lib/history.test.ts`.
- Playwright: keep existing snapshot tests green after the expected assertion updates above. At 1440 and 390, `/app?demo=1` must still render the 30D and All charts (Cumulative is the default; you may also toggle Daily). You do not need to write the screenshot files to `/workspace`; the reviewer will capture those.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and enough Playwright (`e2e/snapshot.spec.ts` at minimum, or `pnpm test` if time allows) before you finish. If you cannot run Playwright browsers, say so; still leave unit tests and typecheck/lint green.
- Record new or substantially edited files in `AI_ATTRIBUTION.md` in the same commit as the file. Do not rewrite PLAN.md or SPEC.md unless a single sentence would otherwise be wrong; prefer leaving them alone.

## Finish report

Print:

- The commits you made (SHA + subject), starting from the already-committed prompt.
- Files changed and a one-line description of each of the three fixes, including the closeness constant you chose and how domain is kept when a tick is skipped.
- Unit test and Playwright counts, and whether they passed.
- Whether All already started at the earliest event or needed a code fix.
