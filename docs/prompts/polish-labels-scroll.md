You are doing a small Midbook console polish in the git worktree at /workspace/midbook-polish2, branch `polish-labels-scroll` (from origin/main, e074e21, which already includes the chart-polish PR). Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on main, never rebase or force-push, never set or use any API key or token, never read, print or echo any secret value. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/polish-labels-scroll.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, and the current code first (`src/AuditLog.tsx`, `src/lib/draft.ts` `reasonLabel`, `src/lib/audit/fixtures.ts`, `src/HedgeGroups.tsx`, `src/components/ui/table.tsx`, `e2e/audit.spec.ts`, `e2e/layout.spec.ts`). Follow the attribution rules. Subtract before adding. No new abstractions, no card redesign, no restyle of typography or colour. Iris owns design. Do not change fetch logic, policy, Telegram, Hedera, or unrelated docs. Do not rewrite PLAN.md or SPEC.md.

Two fixes, and only these:

## 1. Demo (and live) audit rows use the shared human-label function

On `/app?demo=1`, the audit log still shows raw codes such as `open_hedge: deny (over_cap)` and terse lines like `ETH drift -3.50%`. Demo and live already render through the same `summary` / `label` helpers in `src/AuditLog.tsx` — they are not two code paths today. Do not invent a second mapping.

- Extract the existing `summary` function (the human-readable body next to the badge) into a shared pure helper that AuditLog calls for every row, demo and live. Put it next to the other audit helpers (a small addition to an existing `src/lib/audit/` module is better than a new file, unless a new file is clearly cleaner). Unit-test that helper.
- For `policy_decision`, stop interpolating raw `action` / `decision` / `reason` codes. Render a human sentence in this shape, reusing `reasonLabel` from `src/lib/draft.ts` for the reason (do not duplicate that mapping): e.g. `Open hedge denied: over the $500 per-order cap`. "Open hedge" is the action with underscores turned into spaces and the first letter capitalised; "denied" / "allowed" / "frozen" are the human forms of `deny` / `allow` / `freeze`. Use `reasonLabel` for the reason, including the dollar figures it already produces for cap codes.
- The demo fixture currently uses reason `over_cap`, which is not a `reasonLabel` / M6 code (`over_order_cap` is). Switch the fixture (and any tests that mention that raw demo string) to `over_order_cap` so the one existing mapping applies. Do not add a second alias table.
- `draft_event` already uses `reasonLabel`; keep that. Other event types can stay as they are if they are already readable, except do not leave policy_decision as raw codes. Prefer the typographic minus already used elsewhere in the app if you touch a drift figure; do not invent a new drift sentence unless a test requires it.
- Update Playwright audit tests so demo (unconfigured / `/app?demo=1`) and live both assert the human policy-decision sentence, and that raw codes like `open_hedge`, `over_cap`, `over_order_cap` do not appear as visible text in the panel (badges may still say "Policy decision" / "Drift alert").

## 2. At 390px the hedge groups table must not widen the page

The hedge groups table is too wide for a 390px viewport, so the page is cut off on the right (or the document scrolls sideways). The shadcn `Table` already wraps a `data-slot="table-container"` with `overflow-x-auto`, but that is not enough today (likely the container grows with the table instead of scrolling, or another ancestor is not width-constrained). Fix the root cause simply:

- Wrap the hedge groups table in its own horizontal scroll container (`overflow-x-auto`, and `min-w-0` / a bounded width so the page cannot grow with the table). Give the wrapper a stable `data-testid` (for example `hedge-groups-table`) so tests can target it.
- Make the Underlying column sticky-left with a solid background (`bg-background` or the same surface the table sits on), on both the header and the body cells, so the name stays visible while the other columns scroll. Do not use a transparent background.
- Do not redesign the rows as cards. Iris owns design.
- Keep 1440 visually unchanged, including the compact RowActions column (`w-[4.5rem]` / `w-[5.5rem]` as they are). Existing `e2e/layout.spec.ts` tests at 1440 must still pass (table fits, actions column still has room for a second icon).
- If the ungrouped-legs table would also cause document overflow at 390, wrap it the same simple way; do not restyle it otherwise.

Playwright (add or extend tests; `/app?demo=1` at 390 is the important case):

- `document.documentElement.scrollWidth <= document.documentElement.clientWidth` (no horizontal page overflow) at 390.
- The table container is narrower than its `scrollWidth` (it actually scrolls).
- After scrolling the container to the right, the Underlying column is still visible (its bounding box remains at the left of the container, within 1px).
- Existing 1440 layout tests stay green.

You do not need to write the reviewer screenshot files under `/workspace`; the reviewer will capture those.

## Tests and finish

- Unit tests for the audit label helper (policy_decision human sentence, reasonLabel reuse including cap wording, other event types still correct).
- Playwright as above, plus existing audit and layout tests green after assertion updates.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and Playwright (`e2e/audit.spec.ts`, `e2e/layout.spec.ts`, and the new 390 table tests at minimum; `pnpm test` if time allows).
- Record new or substantially edited files in `AI_ATTRIBUTION.md` in the same commit as the file. Put file rows in the Files table, not in the Prompts used section.

Print a finish report: commits (SHA + subject) from the already-committed prompt onward; files changed; the exact human strings you locked in tests; whether the table fix needed a wrapper beyond the existing `Table` container, and why; unit and Playwright counts and whether they passed.
