# M1c — three live-check bugs on 60c25c1 (lean session)

Work only in `/workspace/midbook-m1c`, branch `m1c-snapshot`, HEAD `60c25c1`. Same rules: no push/merge/rebase/force-push, no secrets, no Co-Authored-By, author already 0xJian21, no empty commits, small commits, AI_ATTRIBUTION row with each new/edited file. This prompt is already committed; do not amend it. Do not restyle the Snapshot. Do not start over. Keep the diff tight. If you are close to the session limit, commit coherent pieces and stop rather than leaving a half-edit.

Atlas's live check of #18 at 60c25c1 on `0x6e25e5d971bda9799f7a5242f4720b5b3f939200`: 30D is Nov 7–Dec 4 at +$19,026.24; All is Dec 1–Dec 4 at +$2,242.61; first click on 7D or All shows the failed/unavailable copy until a second click; with the dEaD address ticked, only 3 rows hide and ~95 $0.00 dust rows (LATINA, RUB, LICKO…) still show. Shots in `/workspace/screenshots/m1c/v2-*`. The $0 tick, duplicate message, truncation, colours, and funding−fees matching already pass — do not break them.

## 1. All is narrower than 30D; 30D itself stopped after one ~2000-fill page

`fetchHistory` still uses `{type:"userFills"}` for All (2000 most recent) and `userFillsByTime` for 7D/30D. All must use the **same by-time path**. Never call `userFills`.

`userFillsByTime` caps at about 2000 **per call**. 30D stopped at Nov 7 with a "2000 most recent fills" note, so `collectFills` is not actually paging to the range start. Fix paging:

- After each page, advance `startTime` past the last fill's time and dedupe by `tid` or `hash` (keep a stable key; include those fields on `RawFill`). Continue until the requested window start is reached (short page, or every retained fill and the window start are covered) or a **page cap** is hit.
- If a full page comes back newest-first (or the oldest time in the page is still after the requested start, and a startTime-only retry returns only duplicates), page **older** with `endTime = oldestTime - 1` (keep the range start as startTime). Do not treat one full page as the whole history.
- `collectFills` must return `{ fills, capped, limit }` (or similar). `fillsCapped` is true only when a real cap stopped you, not merely because one page had 2000 rows. The visible note must **name the limit that actually applied** (e.g. the fills page cap, or "2000 fills per userFillsByTime call" only if that is still what clipped you). Drop the generic "2000 most recent fills" wording when it is no longer the path.
- For **All**: page `userFillsByTime` backward from now until the All window start or the page cap. All must **always cover at least as much as 30D**: always fully collect the 30D window first (no cap inside 30D; keep paging until that window is complete), then continue further back until the All cap. After both fetches, All's `windowStart` must be `<=` 30D's `windowStart`. A cached complete 30D can be reused as the first slice of All.
- Funding and fees still share one period. 7D/30D stay complete whenever the source has the data.

Tests (fail first):
- Unit: more than 2000 fills inside a 30D window (e.g. 2500), paginated 2000 per call, oldest-first or newest-first pages; 30D's window starts at the range start (or the first fill in range), not after the first page; dedupe on the boundary; capped All keeps the newest days and is not narrower than a 30D collected from the same data.
- Playwright: a fixture that returns 2000 fills per `userFillsByTime` call, with older fills only on later pages. 30D includes the early-in-window fills (would previously have stopped at page 1). All uses `userFillsByTime` (assert the request type; no `userFills` calls), covers at least the 30D span, and the note names the real limit if All is clipped.

## 2. Loading race

First click on 7D or All shows '—' and "Chart unavailable: History is unavailable: it is still loading or failed to load for a ticked address." until a second click. That copy is for a **failure**, not a load.

- Put in-flight range in **React state** (the `fetching` ref does not re-render). While a fetch for the selected range is in flight and there is no covering cache, show a loading state (e.g. "Loading…" on the headline and chart, `data-testid="snapshot-loading"`). Do not show the unavailable/failed copy.
- Show that failed copy only after a real fetch error, and only if there is no covering cache.
- Switching range must always start the fetch when the cache does not cover it. Look at the history effect deps, `pickHistory` / `coversRange`, `h?.failed === range`, and `RANGE_WIDTH[cur.range] >= RANGE_WIDTH[range]` — a first click must not be skipped or require a second click. A completed 30D must not be treated as covering All.
- Playwright: delay the info mock (~400ms) on `userFunding` / `userFillsByTime`. From a loaded 30D, click All once; assert `snapshot-loading` is visible and the failed/unavailable sentence is not; then assert All figures appear without a second click. Same for 30D → 7D if 7D is not already covered (or if it is covered, it should show 7D data immediately with no loading and no error).

## 3. Small balances

`isSmallBalance` currently returns false when `balanceUsd` is null, so unpriced dust (LATINA, RUB, LICKO…) stays visible. Treat **unpriced and zero-value** balances as small (`usd === null || abs(usd) < 1`). Keep totals inclusive.

Apply the same hide/show rule to the Hedge groups **"Ungrouped legs"** table (spot and dust perp notionals under $1 or unpriced). Lift `showSmall` to `PortfolioView` (or pass it into `HedgeGroups`) so one toggle drives Positions and Ungrouped legs. Keep the HedgeGroups change local (a `showSmall` / `markets` prop and a filter); do not refactor the table.

The toggle reads **"Show small balances (N)"** when dust is hidden, and **"Hide small balances"** (no need for N) while expanded.

Tests: unit — unpriced is small, $0 is small, $0.50 is small, $1 is not. Playwright — fixture with one real balance, several sub-$1 priced balances, and unpriced dust; default hides them in Positions and in Ungrouped legs; `N` is the hidden count; the control reads "Show small balances (N)"; clicking it reveals the rows and the control reads "Hide small balances"; account-value total unchanged.

## Finish
Update any stale tests (including the All-uses-userFills assumption and the "unpriced is never hidden" unit). Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:unit`, and (5173 free) `CI=1 pnpm exec playwright test`. Do not push. Do not commit screenshots.

Final message: commits (`git log --format='%h %an <%ae> | %s' 60c25c1..HEAD`), what changed for each bug, the exact cap-note copy, test counts, anything unproven or unfinished if the session ran short.
