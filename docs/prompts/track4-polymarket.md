Worktree /Users/jianwei/dev/midbook-wt/track4, branch `track4-polymarket` (Track 2 console plus the signals server layer). Work only there; Tracks 3 (news) and 5 (perp + prediction hedge) run in parallel from the same base, so keep changes additive: new UI in new files, small localized edits to the shared chat and connector files.

Jian's decision (design/README.md): Polymarket is suggestion and preview only. It has no testnet, and executing there would break the testnet-only rule.

HANDOVER_V2 Track 4, Polymarket trends to suggestions:
1. Browser client `src/lib/signals/polymarket.ts`: fetchTrending with an AbortSignal, strict parse, honest errors.
2. Chat: after the hedge analysis of an address, a "Checked Polymarket trends" tool card with a one-line result, then suggestion cards from `suggestHedges`: the plain-words suggestion, the market link (polymarket.com, rel=noopener), price/probability, suggested stake and payout, and a preview intent block badged "Preview · not executable" with no approve or execute button (plus a "Why preview only?" disclosure). Related markets as a compact list. "polymarket" / "trends" / "what's trending" in chat runs the step for the session's read or the demo portfolio; a home chip "What's trending on Polymarket?". Demo mode uses the live endpoint or shows an honest error, never invented markets. Suggestions persist in the session.
3. Plugins: Polymarket from "coming soon" to read-only live, with a Test that calls /api/polymarket/trending and shows the top market; "Preview only — no execution" visible on the card.
4. Tests: Vitest for the client parse and new pure helpers; Playwright e2e/polymarket.spec.ts with the trending route and the HL info API mocked (address → trends card → suggestion card with preview badge and no execute button; error path; Plugins Test). Existing chat and plugins specs updated for the flipped status.
5. typecheck, lint, build and test pass (`CI=1 PW_PORT=5291`); never pkill by pattern; restore docs/screenshots after tests.
6. Screenshots at 1440x900 and 390x844 of the suggestions in chat (live Gamma API, demo portfolio) and the Plugins card, in docs/screenshots/v2/track4/.

Rules: small commits, no trailers, no rebase/amend/force-push; an AI_ATTRIBUTION.md row per file in the same commit; never read .env or print env values; no keys, no orders, no Polymarket execution, no new dependencies. Push `track4-polymarket`; no PR or merge.
