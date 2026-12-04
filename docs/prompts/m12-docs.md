You are writing Midbook's M12 documentation in the git worktree at /workspace/midbook-m12-docs, branch `m12-docs` (from origin/main, b6b2acc). This is a docs-only change. Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on main, never set or use any API key or token, never read, print or echo any secret value. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/m12-docs.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, README.md, .env.example, package.json, and the current code first. Follow the attribution rules. Make no quantum-resistant, quantum-proof, or AI-proof claims, anywhere. No unverified claims: describe only what the code and docs actually do today, and label plans as plans. Do not invent features (MCP/x402, M7 execution, Uniswap quotes, ENS) as if they already work. Do not rewrite PLAN.md or SPEC.md unless a single sentence would otherwise contradict these new docs; prefer leaving them alone.

Do not change application code, tests, config, CI, CLAUDE.md, or .env.example. Docs and attribution only.

## 1. README.md

Rewrite README so it covers, in one pass (keep it tight, one screen's worth of product plus the sections below):

- What Midbook is, in one screen: an agent that watches and hedges solo Hyperliquid basis traders (spot long + perp short). Hedge groups, drift, funding, liquidation distance, drafted fixes that a human approves. Telegram-first, with a web console at `/app` and a landing page at `/`. Built for ETHGlobal Agentic Markets. Be honest about status: Phase 1 is still the default (read-only). M7 live execution is not built. MCP/x402, Uniswap quotes and ENS are planned, not shipped.

- The security model in SPEC's own wording. Include: permission tiers (T0–T3); the M6 checks (spend caps + venue/market allowlist; fail closed); caps of $500 per order and $2,000 per day (these are `DEFAULT_POLICY_CONFIG` in `src/lib/policy/config.ts`); owner-only Telegram; read-only by default; the one-time agent key per move plan for M7 (SPEC security item 1 and T2: no standing trade key; after the user confirms a drafted move and M6 allows it, they approve a one-time, trade-only key for that move). Do not paraphrase away SPEC's accuracy wording (one-time is Midbook-enforced; "impossible by construction" is Midbook's action builder, not a Hyperliquid restriction; an agent key cannot withdraw or send funds to another address, but Midbook never builds vault or sub-account transfers and M6 blocks them). T3 is a possible later opt-in, off by default, not required for the hackathon.

- How to run it: `pnpm install`, `pnpm dev`, `pnpm bot`, tests (`pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:unit`, `pnpm test`). Env names only, no values — point at `.env.example`. Mention the bot is long-polling (not a webhook), one poller only (lock file, persisted offset, clears any webhook on startup). Mention Hedera testnet topic create/post scripts by name only.

- A clear note that `/api/explain` and `/api/audit` are Vite dev-server (and preview) middleware only for now. They are not a production server. `/api/explain` has an origin allowlist and a per-IP rate limit (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`). `/api/audit` POST is same-origin, 4 KB, draft events only, with a 25-post cap per process. Without `OPENROUTER_API_KEY`, Explain returns the rule-based text.

Keep a short pointer to AI_ATTRIBUTION.md, docs/SPEC.md, docs/PLAN.md, and the new keys note and demo script.

## 2. AI_ATTRIBUTION.md must be complete

Every merged PR and every file in `docs/prompts/` needs a row. Check `git log origin/main` (and the Files / Prompts used sections) for gaps. Do not invent authors or prompts you cannot see in the log or the existing file.

Known gap to start from (there may be more): `docs/prompts/m5-review.md` is in the repo (`cd956e7 Record the M5 review prompt`) but is not mentioned in AI_ATTRIBUTION.md at all. Add it.

If there is no explicit PR table, add a compact one (PR number, branch or title, merge commit, and a pointer to the prompt or files row). Merged PRs on main through b6b2acc include at least #2 ci, #3 m1-portfolio, #4 m2-hedge-groups, #5 and #8 m12-landing, #6 docs-model-b, #7 m3-explain, #9 m6-caps, #10 landing-security-accuracy, #11 m8-hcs, #12 m3-labels, #13 m4-draft, #14 explain-guard, #15 m8-draft-events, #16 m5-telegram, #17 m1b-watchlist, #18 m1c-snapshot. Confirm against `git log`. Do not claim a PR is missing from the files table if the work is already recorded under a milestone section — just make the PR number discoverable.

Also add a Prompts-used pointer for this M12 docs prompt (`docs/prompts/m12-docs.md`).

## 3. Keys note

Add `docs/KEYS.md` (preferred over stuffing the README). Short and honest: how keys and secrets are handled today, and what the M7 plan is. What the model does and does not protect. Cover: secrets only in server-side env (never `VITE_`, never committed, never printed); the agent wallet key is only ever read from env at execution time (M7+, not built yet) and is never printed or stored; Telegram, OpenRouter and Hedera operator keys are server-side only; Hedera is testnet only and only used for topic create and audit messages (never HBAR transfers). No quantum-proof, quantum-resistant, or AI-proof claims. Link it from the README.

## 4. docs/DEMO_SCRIPT.md

A 2–3 minute outline a presenter can follow, based on what the code actually does now. Open `/app?demo=1` (the idle `/app` page has a "Try demo data" link). All demo figures are invented and must stay labelled "Demo data".

Walk through, in this order, with the real UI copy and numbers from the code / e2e tests (do not invent different figures):

1. Hedge groups: HYPE is hedged (drift 0%). ETH has drifted +30%. SOL is under-hedged by 3 (+2.91%) and near liquidation (+10%). Only drifted groups have a Draft button.
2. Explain: the Explain action on a group (works without an OpenRouter key: rule-based text; with a key, the dev-server `/api/explain` path). Do not present LLM output as required for the demo.
3. A draft over the cap gets denied: Draft on ETH → "Sell 3 ETH perp, about $9,000.00, to cut drift from +30.00% to 0.00%". Rule: "Over the per-order cap of $500.00, so Midbook won't draft this for approval." No Approve button. Reject/Dismiss still records the decision. Nothing is sent to the exchange.
4. The SOL $300 draft gets approved: Draft on SOL → "Sell 3 SOL perp, about $300.00, to cut drift from +2.91% to 0.00%". Rule: "Allowed by: within caps ($500 per order, $2,000 per day)". Approve records the decision with a time; Approve/Reject then disappear. Nothing is sent to the exchange.
5. The audit log on HashScan: after the console drafts, the audit panel should show the events (drafted / denied / approved / rejected) when `POST /api/audit` is available (dev server, topic id `0.0.11719294` in `hcs.config.json`). Every HashScan link should be the topic page https://hashscan.io/testnet/topic/0.0.11719294 (per-message HashScan pages 404 on testnet; entries show the sequence number). If a step needs the dev server and a configured topic, say so. Do not claim a particular sequence number unless you have just observed it.
6. The Telegram alert with Approve: `pnpm bot` can send a one-shot demo drift draft when `TELEGRAM_DEMO_ALERT` is exactly `1` (names only, no values). It uses the demo SOL group. Approve/Reject only record the decision in that bot process (M4 `decideAndEmit`); nothing is sent to the exchange. Owner-only.
7. The snapshot: the Snapshot card on the same demo view (net PnL = funding − fees, Cumulative/Daily chart, range toggles, "Demo data" chip). No info API calls in the demo view.

You must actually run the app (`pnpm dev`) and click through `/app?demo=1` (and the landing at `/` if useful) to confirm each step exists. Playwright's existing tests (`e2e/draft.spec.ts`, `e2e/data-source.spec.ts`, `e2e/snapshot.spec.ts`, `e2e/audit-events.spec.ts`, `e2e/explain.spec.ts`) are supporting evidence, not a substitute for opening the UI. If a step does not work, flag it in the script as not working yet (or in progress) instead of describing it as working.

Important and already verified in the current main code, which you should re-confirm: `server/telegram/run.ts` does not pass `onEvent` into `createBot`, so a Telegram Approve/Reject is not posted to `/api/audit` and does not show up in the console audit log. Atlas is wiring that in a parallel PR. Mark that part as in progress / not on main, even if the Telegram buttons themselves work inside the bot.

Also flag if you cannot live-check a step (for example, you must not send a real Telegram message or use any secret). Describe how that step works from the code, and say you did not fire a live bot message.

## Commits

Small, focused commits, for example: README; docs/KEYS.md; AI_ATTRIBUTION completeness; docs/DEMO_SCRIPT.md. Add an AI_ATTRIBUTION row in the same commit as each new file. After commits, run `git log --format='%B' -n 8` and confirm there are no Co-Authored-By trailers.

## Finish report

Print: files changed; commits and SHAs; any demo step that is not working or was not live-checked, and why; any attribution gap you could not resolve; confirmation of no quantum/AI-proof claims; and that you did not push.
