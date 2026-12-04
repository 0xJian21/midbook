# M1c follow-up — funding windows, Iris must-fixes, Atlas live-check fixes

Work only in `/workspace/midbook-m1c` (branch `m1c-snapshot`, current HEAD `9bbd975`). Same rules as `docs/prompts/m1c.md`: no push/merge/rebase/force-push, no secrets, no Co-Authored-By, author is already 0xJian21, no empty commits, small focused commits, AI_ATTRIBUTION.md row in the same commit as each new or edited file, tests first where a test can fail first. This prompt file is already committed; do not amend that commit. Do not start over or rewrite the Snapshot from scratch. Do not touch the UI except as listed below.

Iris has accepted all six earlier deviations, with one change to (3) noted in A2. Atlas's live HL check on 9bbd975 mostly passed; his shots are in `/workspace/screenshots/m1c/` (look at `04-uppercase-duplicate.png`, `03-range-*.png` if useful).

---

## A. Engineering: funding / fee window (Atlas)

Currently `collectFunding` / `fetchHistory` page `userFunding` oldest-first from `now - 365d` with a 20-page cap, which drops the most recent days. `buildHistory` then sets `lastDay` to the day before the newest returned funding day (see the test "ends the window before the last funding day when the page cap was hit"). That is the bug.

### Required behaviour
- Fetch funding from the **selected range's start**: `startTime` = start of today−6 days for 7D, today−29 days for 30D, today−365 days for All. 7D and 30D must always be complete (do not apply the 20-page cap to them: keep paging until the last page is short). Only **All** may hit the 20-page cap.
- The Hyperliquid `userFunding` API returns the **earliest** 500 rows in `[startTime, endTime]` and pages forward with the last timestamp as the next startTime. For All, if you page forward from 365 days ago and hit the cap, you lose the newest days — that is exactly what is wrong. When All is capped you must **keep the most recent days** and drop the oldest. Implement a newest-first collection for the capped All path (page backwards from now, or otherwise guarantee the retained slice includes `now` / today). Update `collectFunding` (or add a sibling with tests) so the cap invariant is: `capped === true` implies the newest retained event is in the most recent page, and the missing data is at the old end.
- When All is capped, clamp `windowStart` (the oldest day is missing / only partly covered, so start the day after the oldest retained event, consistent with the fills-cap rule). `lastDay` stays today. **Do not** move `lastDay` backward. Rewrite the existing unit test that currently expects `lastDay` to be the day before the newest funding event.
- The visible note must say the **oldest** days are missing, not the newest. Plain language, e.g. "Oldest funding days are missing (page limit). Showing from <date>."
- **Fees, same rule.** `userFills` returns the 2000 most recent fills (already newest-first). Keep that clip; it is honest. For 7D and 30D, prefer `userFillsByTime` (or equivalent) with `startTime` = the range start so those ranges are complete when the 2000-fill cap would otherwise clip them. If All (or a fills cap) clips, keep the newest fills, set `windowStart` from the day after the oldest retained fill, and say the oldest days are missing. Existing note "History starts Dec 21 (Hyperliquid returns the 2000 most recent fills)" can stay in spirit but must also plainly say the range is limited to the history available (see C3).
- **Funding and fees must cover the SAME period: never mix periods.** After both sources are in, set one effective `windowStart` / `lastDay` to the intersection (the tighter clip). If fees only go back to Dec 1, funding from November is dropped, and vice versa. Add a unit test: funding going back 30 days + fills capped to 4 recent days → the history window, daily series, 7D/30D/All totals and the "Showing …" label all use those 4 days only; older funding is not in the net.
- **Range toggle refetches or reuses cached data correctly.** `fetchHistory` must take the selected range (and `now`). Console currently fetches history once per address with no range; change that. Cache per address by the time range actually covered (`coversFrom` / `coversTo`, plus whether it was capped). Reuse when the cache already covers the requested start and the requested end (a complete 30D covers a later 7D; a complete All covers 7D and 30D). Refetch when the user widens the range (7D → 30D/All) or when a cached All is capped such that it does not fully cover 7D/30D — in that case a 7D/30D click must fetch from that range's start so 7D/30D stay complete whenever the source has the data. Do not show 7D data after the user clicks 30D. Abort in-flight fetches on range change / unmount as needed. Demo data is unchanged and still makes no API calls.
- Existing 7D/30D/All headline numbers in `e2e/snapshot.spec.ts` must stay correct for the current fixtures (those fixtures are small and must not be broken).

### Tests (required)
- Unit: newest-first / cap keeps the newest events and drops the oldest; 7D/30D collection is complete even when a 365d oldest-first walk would have hit the cap (mock a pager that returns 500-row pages of old events when startTime is old, and recent events when startTime is in the last 30 days); boundary-ms dedupe still holds; mixed-period clip (funding vs fees) as above; `buildHistory` on a funding cap no longer shortens `lastDay`.
- Playwright: a fixture that would previously have hit the 20-page cap (many old funding pages when startTime is a year back, plus recent 7D/30D events). 7D and 30D headlines / series include the recent events (they are complete). All may show the cap note, which says the **oldest** days are missing, and the recent days are still present in the All data.
- Playwright: when the effective window is shorter than the selected range (C3), the "Showing … (limited by available history)" text is visible and the note is plain.

---

## A2. Iris, accepted deviation (3), one change
`$` figures always show by default. Only the `$ | APR` **toggle** hides when capital is unknown (null or ≤ 0). Do not hide the dollar headline, subline or chart. The unit stays `$`. This is already close (`unit` is forced to `"usd"`); do not regress it.

---

## B. Iris must-fix (do these; don't otherwise restyle)

1. **Daily chart `$0` tick.** Add a labelled `"$0"` tick on the solid $0 baseline (the exact label `$0`, not `$0.00`, when the unit is dollars). The tooltip keeps the sign (`−$15.40`, `+$2.00`, etc.). `yTicks` already includes 0; if the label isn't visible, fix the formatter / tick rendering. Add or adjust a unit or Playwright assertion that the Daily chart exposes a `$0` tick label.
2. **Brand tokens, values only, no per-component colour edits.** There is no `globals.css`; tokens live in `src/index.css`. Change **token values only** in that file. Map Iris's palette onto the existing names, including the `.dark` palette (Landing and Console both use `className="dark … bg-background text-foreground"`) and the `--color-snapshot-*` tokens:
   - bg `#0B0F14` → page background
   - panel `#111B2B` → card / snapshot surface
   - raised `#18253A` → raised / border-adjacent / input-like surfaces
   - text `#E8EEF6` → foreground / snapshot text
   - muted `#8B99AE` → muted foreground / snapshot label
   Do not hardcode these in components. After the change, take (or leave a hook for) screenshots of `/` and `/app` — the parent will also shoot them; if you can, write `/workspace/midbook-m1c-v2-landing-1440.png` and a console shot. Check that landing and console still look right (text readable, no white-on-white, accent `#6E8BFF` unchanged, status colours unchanged).
3. **Address rows, middle-truncate** to `0x1111…1111` (0x + first 4 hex + ellipsis + last 4 hex) at both 390 and 1440. The full address goes in `title` and/or an accessible tooltip. Checkbox / remove `aria-label`s keep the full address. Add a small pure helper with a unit test, and a Playwright check at 390 and 1440 that the visible text is the truncated form and the `title` is the full address. Existing tests that look up checkboxes by `Include ${ADDRESS}` still pass because the accessible name stays the full address.

### Nice-to-haves — do them, they are small
- At 1440 (`md+`), put `$ | APR` on the **same row** as `7D | 30D | All`. At 390 keep: chart-type left and unit right on one row under the headline, range on the next row. Update the 1440 layout Playwright assertions in `e2e/snapshot.spec.ts`.
- Change the included-components / sub-label to **"Funding − fees"** (the line under the headline that today is `NET PNL · funding − fees` / `netLabel()`). The `NET PNL` header label stays. Update unit and Playwright assertions that expect the old string.
- On Positions, the trailing `—` for a row that is not a hedge group: give it the tooltip **"Not in a hedge group"** (preferred) rather than "Not enough data to judge this position," or drop the dash. Hedge-group rows that lack status inputs can keep the data-unavailable tooltip. Add a test if easy.
- Explain icon button: confirm it has `aria-label` and `title` ("Explain" / "Explaining…"). Improve if missing. There is no Draft button on this branch; do not add one. The `RowActions` slot comment can mention Draft should get the same treatment when it lands.

---

## C. Atlas live-check fixes (put on this branch even if #1 is really M1b code)

1. **Re-adding an existing address in a different hex case is refused silently and the input clears.** Fix: `addAddress` should distinguish a duplicate from a successful add (e.g. `{ ok: false, error: "Already in your watchlist" }` or a dedicated result). The form shows that message (same error path as an invalid address is fine) and **keeps the input text**. Tick state of the saved address is unchanged. Unit test + Playwright (add an address, add it again in a different case, expect the message, expect the input to still contain what was typed, expect one row). Update any test that assumed a duplicate was a silent no-op with a cleared input (`e2e/watchlist.spec.ts` "duplicate address with different hex case is a no-op").
2. **Dust: a dust-heavy wallet makes Positions/Spot ~100 rows of $0.00 tokens.** Hide balances whose USD value is **under $1** behind a **"Show small balances (N)"** toggle, **off by default**. `N` is the count hidden. Totals (account value, margin, withdrawable, Net PnL, charts) still include everything. USD value: USDC (and obvious stables) = the balance total; otherwise `total * markPx` from `view.markets` (try the coin and the `underlyingOf` mapping). If the USD value cannot be known, do not hide the row. Apply this to cash / ungrouped spot rows and to dust legs that would otherwise appear as their own Positions rows; do not hide a hedge-group row just because a residual is small. Unit tests for the filter; Playwright: a fixture with several sub-$1 balances and one real balance, default view shows only the real one plus the toggle with the right `N`, turning it on reveals the dust, totals unchanged. The parent will shoot `/workspace/midbook-m1c-v2-dust-1440.png`.
3. **Short available history vs selected range** (Atlas's 0x6e25 case: every range showed Dec 1–Dec 4 because of the 2000-fill clip). Keep the clip; it is honest. When the effective window is **shorter than the selected range**, show **`Showing Dec 1–Dec 4 (limited by available history)`** next to the range toggle (use the same date style as the rest of the Snapshot, local days, en-US short month). Also make the notes line say plainly that the range is limited to the history available. Funding and fees already share one period (section A). 7D over a 4-day window, 30D over a 4-day window, and All over a 4-day window should all show that "Showing …" sentence with the same dates. If the window is as long as the selected range (or All and the account really only has a few event days but the available history was not clipped — i.e. `truncated` is false and firstDay is just when activity started), do **not** show this "limited by available history" sentence; All of a young unclipped account is not a limitation. Add unit tests for the helper that decides whether to show it and for the copy, plus the Playwright check in section A.

---

## D. Tests, verification, screenshots

Update every test that the above makes stale. All existing unit and Playwright tests must stay green (intent preserved).

Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:unit`, and (after `ss -ltn | grep 5173` is empty) `CI=1 pnpm exec playwright test`. Fix everything you broke. Do not push. Do not commit screenshots.

If easy, write these shots (1440, fixture-backed or demo as appropriate); otherwise leave them, the parent will take them:
- `/workspace/midbook-m1c-v2-daily-1440.png` — Daily view
- `/workspace/midbook-m1c-v2-console-1440.png` — `/app?demo=1` so a hedge group and the Explain icon column are visible
- `/workspace/midbook-m1c-v2-landing-1440.png` — landing after the token change
- `/workspace/midbook-m1c-v2-limited-1440.png` — short available-history note visible
- `/workspace/midbook-m1c-v2-dust-1440.png` — dust toggle visible, dust hidden by default

Final message: commits (`git log --format='%h %an <%ae> | %s' 9bbd975..HEAD`), what changed in each of A/B/C, which nice-to-haves you did, test counts, note copy for the cap and the short-window case, anything unproven.
