You are doing a small follow-up on Midbook milestone M4 in the git worktree /workspace/midbook-m4 on branch `m4-draft` (HEAD 46ba1f2). Stay inside this worktree. Never push, never touch the remote, never switch to or commit on main, never set or use any API key or token. Do not read or copy from /workspace/midbook-proto, the landing, the brand kit, PerpLens, or any other Midbook folder.

Git identity is already configured (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers.

Read CLAUDE.md and follow it. Simple code, subtract before adding, no speculative abstractions, fix root causes. Do NOT invoke /mattpocock-skills:tdd, /code-review, /pstack, subagents, or any other skill — session budget is tight (about 5% of the window left). Do the work directly.

Save this prompt verbatim as docs/prompts/m4b.md and add an AI_ATTRIBUTION.md prompt section "### M4 follow-up: under-cap demo, deny copy, decision time (Claude Code)" pointing at that file. Add or update file rows in the same commit as each file change.

## Why
Atlas's browser check of PR #13 mostly passed, with one blocker and two fixes. Every demo draft is over the $500 per-order cap, so Approve is unreachable in `/app?demo=1`. The deny copy (from M6) says "It needs explicit human approval" but there is no Approve button. Approved/Rejected cards should show the decision time.

## 1. Blocker: under-cap demo group (keep the ETH deny)

In `src/lib/demo.ts`, keep HYPE fully hedged (drift 0%, no Draft button) and keep ETH exactly as it is (spot 10 UETH vs perp short 7, mark 3000, sell 3 ETH = $9,000, +30% drift, over the cap).

Give SOL a small under-hedge on the already-allowlisted SOL market so the fix lands in the $100–400 range and passes `isDriftAlert` (> 2%, not equal to 2%). Recommended numbers, do the math and use these unless they are wrong:

- Keep markPx 100, perp szi -100, positionValue 10000, liquidationPx 110 (near-liquidation +10% must remain; `liq-badge-SOL` stays "Near liquidation").
- Change USOL total from 100 to 103. Fix = sell 3 SOL, notional $300, drift = 3/103 ≈ +2.91% (over the 2% alert, so `draft-btn-SOL` appears). Drift after the rounded fix should be about 0.

Update the comment in demo.ts. Do not change HYPE or ETH.

Update tests that assume only ETH drifts in the demo:

- `e2e/draft.spec.ts` "only drifted groups get a Draft button": ETH and SOL have Draft, HYPE still does not.
- Keep the existing ETH over-cap demo test, but it must assert the new deny copy (item 2) and still shot the deny card before reject.
- Add a Playwright test on `/app?demo=1` (not only the live SMALL_ADDRESS fixture): click `draft-btn-SOL`, the card shows Approve, the rule line is the within-caps allow text, the summary is the $300 SOL fix, status Drafted, "Demo data", no exchange calls. Click Approve: status Approved, Approve/Reject gone, decision time visible (item 3). Reload: Approved and the same decision time persist. Save screenshots of the allowed (pre-approve) card and the approved card at 1440 and 390 to `docs/screenshots/m4-allowed-{1440,390}.png` and regenerate `m4-approved-*.png` from this approved demo card (or keep approved shots from this path). The existing live SMALL_ADDRESS approve/reject tests should still pass; update them if decision time or types change.
- `e2e/data-source.spec.ts` should still pass (HYPE no drift badge, ETH drifted, SOL near liquidation). If SOL also shows a Drifted badge, that is fine unless a test forbids it — do not remove the near-liquidation badge.
- Leave the live hedge/portfolio fixtures alone unless a test breaks for a real reason.

## 2. Deny copy: do not promise an approval path. Do not edit M6 policy.

`src/lib/policy/policy.ts` is from PR #9 (m6-caps), already merged into this branch. It appends `APPROVAL = "It needs explicit human approval."` to over_order_cap (and over_day_cap, venue/market denials). Do NOT edit anything under `src/lib/policy/`. Do not change #9. Keep `decision.message` as M6 returned it (source of truth for the policy verdict).

Frame the UI rule line in M4 (`ruleLine` in `src/lib/draft.ts`, used by DraftCard). For `over_order_cap`, do not show the M6 message verbatim. Show a line that uses the config cap via the existing `formatUsd` helper (do not hardcode "$500.00"), in this voice:

  Over the per-order cap of $500.00, so Midbook won't draft this for approval.

Switch on `decision.reason`, not a string match of the M6 message. For `over_day_cap`, frame similarly (won't draft for approval) using the config day cap, so that message also does not promise Approve. For other denies, do not leave the trailing "It needs explicit human approval." sentence on the card — strip that sentence from the displayed rule line only (keep `decision.message` untouched). Do not duplicate M6's "No action taken: …" string for the over-cap case; the M4 framing is the display text.

Update unit tests: `draft.decision.message` still starts with "No action taken:" and still has reason `over_order_cap`; `ruleLine` for that deny is the new M4 framing, not `decision.message`. Update the Playwright ETH deny assertion to the new rule-line text (it should include "won't draft this for approval" and the formatted $500.00 cap; it must not include "It needs explicit human approval").

## 3. Decision time on Approved and Rejected cards (nice to have, do it)

Keep `draftHedgeFix` and `decide` / `decideAndEmit` pure: they must not read the clock. Add an optional `decidedAt?: number` on `Draft`. Change:

- `decide(draft, to, now)` — when the status actually changes to approved or rejected, set `decidedAt` to `now`. Unchanged drafts are returned as the same object with no new field. Drafted drafts have no `decidedAt`.
- `decideAndEmit(draft, to, now, onEvent?)` — pass `now` through.

Update all call sites, including `src/HedgeGroups.tsx` (`Date.now()` is allowed only in the UI layer) and every unit test that calls `decide` / `decideAndEmit`.

Show the time on Approved and Rejected cards only, in the viewer's local time, short format (e.g. `toLocaleString` with `dateStyle: "short"` and `timeStyle: "short"`). Add `data-testid={`draft-decided-at-${underlying}`}`. Hide it when `decidedAt` is missing.

Persist `decidedAt` with the decision in localStorage (`draftStore`). Validation: if `decidedAt` is present it must be a finite number; if it is absent, still accept the stored draft (old records without it must load and must not throw). Round-trip tests should cover a decided draft with `decidedAt`. Playwright: after approve or reject, the time node is visible and non-empty, and the same text is still there after reload. Do not assert a hardcoded clock time.

## Finish

Small, focused commits (roughly: prompt + attribution row; demo data; ruleLine framing + unit tests; decidedAt + store/UI + tests; Playwright updates). Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and `pnpm exec playwright test e2e/draft.spec.ts e2e/data-source.spec.ts` (plus any other e2e you think the demo change could break). Fix every failure. Do not push.

Final message: commits (hash + subject), the exact SOL demo size/notional/drift, the final deny rule-line string and that it lives in M4 `ruleLine` (policy.ts untouched), test counts, screenshot paths, anything unproven.
