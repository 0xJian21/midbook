# M1b — multi-address watchlist

Work only in this worktree: `/workspace/midbook-m1b`, branch `m1b-watchlist`, based on `origin/main` at `f9fdcac` (M3 already merged). Read CLAUDE.md, docs/SPEC.md and docs/PLAN.md first.

This is Midbook, a from-scratch ETHGlobal build. Do not copy anything from midbook-proto, landing v10, the brand kit, or PerpLens. Do not push, do not merge, do not touch `main`, do not rebase or force-push. Do not read, print, echo, or set any secret or env value (including `HEDERA_*`, `HL_TESTNET_*`, `MIDBOOK_GH_TOKEN`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`, `TELEGRAM_*`). Never set `ANTHROPIC_API_KEY`. Never add a Co-Authored-By trailer. Commit author is already `0xJian21 <75770793+0xJian21@users.noreply.github.com>`.

## Goal

Add a localStorage multi-address watchlist to the `/app` console. Each saved Hyperliquid address has a tick box that includes it in an aggregated, read-only Portfolio view (totals and positions summed across the ticked addresses).

Rules:
- Strictly read-only: no wallet popup, no signup, no key, no signing, no agent wallet.
- Label invented/fixture/demo data "Demo data" and real API data "Live" (reuse `DATA_SOURCE_LABEL` in `src/lib/demo.ts`).
- Plain styling, existing shadcn components. Add `checkbox` with `pnpm exec shadcn add checkbox` if you need it. Iris's M1c Portfolio snapshot comes next, so do not build charts, Cumulative/Daily toggles, or the 390px snapshot layout. Keep aggregation as a clean pure function M1c can reuse to filter totals, chart and rows.
- Validate addresses: `0x` plus 40 hex characters (reuse `ADDRESS_RE` in `src/lib/hyperliquid.ts`).
- Dedupe case-insensitively: adding the same address with different hex case is a no-op and keeps the already-saved form.
- Empty state copy, exactly: `Paste a Hyperliquid address to see your PnL.` Keep the existing "Try demo data" link.
- Never treat missing data as $0. An API value of `"0"` or `"0.0"` is a real zero and may be summed. A failed fetch, a still-loading address, a missing/unparseable field, or a `null` portfolio must not be coerced to 0. Incomplete totals render as "—" (`dash` from `src/lib/format.ts`).

## Pure function (required)

Put validation/dedupe and aggregation in `src/lib/` as pure functions with unit tests written first (red, then green). Suggested shape, adjust names if needed, but keep this contract:

```ts
aggregatePortfolios(
  selected: Array<{ address: string; portfolio: Portfolio | null }>
): AggregatedPortfolio
```

`AggregatedPortfolio` must be something M1c can feed without UI knowledge:
- Totals (`accountValue`, `totalMarginUsed`, `withdrawable`) are `string | null`. A total is a summed decimal string only when every selected item has a parseable number for that field. If any selected item has `portfolio === null` or a missing/unparseable field, that total is `null` (UI shows —). Do not sum the addresses that happened to load and present that partial sum as the total.
- Positions: merge by `coin`. Sum `szi`, `positionValue`, `unrealizedPnl`. `entryPx`: size-weighted average only when every contributing leg has a non-null entry; otherwise `null`. `liquidationPx`: the shared non-null value if every contributing leg has the same one; otherwise `null`. `leverage`: keep it only when every contributing leg has the same type and value; otherwise do not invent a number. `cumFunding.sinceOpen`: sum only when every contributing leg has it; if any is missing, omit it (do not treat the missing one as 0).
- Balances: merge by `coin`, summing `total` and `hold`.
- `markets`: union of the contributing maps.
- `fetchedAt`: the most recent among contributing portfolios, or `null` if none.
- Also expose enough for the UI to be honest: which selected addresses contributed, and which were missing/failed, so a partial load is visible and totals stay "—" until every ticked address has a real portfolio.

Empty `selected` should return null totals, empty rows, and no invented zeros.

## Watchlist behaviour

Store the list in `localStorage` under one key (e.g. `midbook.watchlist`) as `{ address: string, included: boolean }[]`. Do not persist fetched portfolio payloads as a substitute for a live refetch on load.

UI on `/app`:
- Address field plus a submit control to add a valid address to the watchlist, ticked (included) by default.
- A list of saved addresses, each with a checkbox (include in the aggregate) and a remove control.
- The main view is the aggregated portfolio of the ticked addresses: the same totals, last-updated, hedge groups, perp table and spot table the console already shows, driven by the aggregated result. Hedge groups can keep using `groupLegs` on the aggregated positions/balances/markets.
- Removing the last address returns the empty state.
- Unticking an address excludes it from the aggregate immediately; totals and rows change.
- A per-address fetch error stays in the list, shows an error for that address, and makes the aggregate totals "—". Do not drop the address and do not use 0 for it.
- `/app?demo=1` stays as it is: invented `DEMO_PORTFOLIO`, "Demo data" badge, no Hyperliquid info API calls.
- Live aggregated (or single-address) data uses the "Live" badge, same as today.
- Keep `/app?address=0x…` working so existing Playwright tests stay green: a valid `address` query adds that address to the watchlist if missing (ticked) and loads it; the form may still write `?address=` on submit. Invalid `?address=` (or submitted invalid text) shows the existing invalid-address error and must not call the info API. If you rename the "Load" button or the "Wallet address" label, update the tests that use them.
- No badge on the empty state, invalid address, or a state with no successful portfolio (same idea as `e2e/data-source.spec.ts`).

## Tests

Unit (Vitest, under `src/**/*.test.ts`):
- validation (accept 0x + 40 hex, reject anything else)
- case-insensitive dedupe and add/remove
- aggregation: two addresses sum; same-coin positions and balances merge; missing/null portfolio does not become 0 (totals are null); one of two failed → totals null; empty selected → null totals, no zeros; an API `"0"` is a real zero and sums as zero

Playwright (new spec, e.g. `e2e/watchlist.spec.ts`) with mocked HL info calls (nothing hits the live API):
- add an address
- remove an address (back to the exact empty copy)
- tick/untick changes totals (use two fixture addresses with different, obvious numbers so the summed and single-address totals are unambiguous)
- empty state shows exactly `Paste a Hyperliquid address to see your PnL.`
- persistence: add two addresses, untick one, reload, the list and tick state remain, and the visible totals still match the ticked subset

Extend `e2e/fixtures/mock-info.ts` so it can return different clearinghouse/spot payloads per `user` without breaking the existing type-keyed API used by `portfolio.spec.ts`, `hedge.spec.ts`, `data-source.spec.ts`, and `explain.spec.ts`. All existing Playwright tests must stay green.

## Commits and attribution

Small, focused commits, one logical change each. First commit: add this prompt at `docs/prompts/m1b.md` and a row for it in `AI_ATTRIBUTION.md`. Add a row in the same commit as each new or substantially edited file. Update `docs/PLAN.md` M1 status to record M1b (watchlist + aggregation, awaiting review), in a later small commit, with an attribution note if you touch PLAN.

When done, run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and `pnpm exec playwright test`. Fix failures. Do not push.

End with a short report: commits (SHA + subject), files changed, unit and Playwright counts, anything unproven.
