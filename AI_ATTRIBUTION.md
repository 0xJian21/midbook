# AI Attribution

Midbook is built from scratch during the ETHGlobal "Agentic Markets" window. This file records which files were written by AI and which prompts were used.

## Files

| Path | Author | Notes |
|------|--------|-------|
| PROMPT.md | human | Prompt for the Phase 0 docs, written by Jian Wei. |
| CLAUDE.md | Claude Code | Generated from the Phase 0 prompt. |
| docs/SPEC.md | Claude Code | Generated from the Phase 0 prompt; security model supplied by Jian. |
| docs/PLAN.md | Claude Code | Generated from the Phase 0 prompt. |
| AI_ATTRIBUTION.md | Claude Code | Generated from the Phase 0 prompt. |
| README.md | Claude Code | Generated from the Phase 0 prompt. |
| README.md, CLAUDE.md | Cursor cloud agent | M0 status line, and CLAUDE commands set to `dev`, `build`, `typecheck`, `lint`, `test`. |
| package.json, pnpm-lock.yaml, index.html, vite.config.ts, tsconfig.json, tsconfig.app.json, tsconfig.node.json, .oxlintrc.json, .gitignore, .env.example, public/favicon.svg, src/main.tsx | Cursor cloud agent | Vite + React + TypeScript scaffold (create-vite, pnpm). `.env.example` has names only; no values. |
| src/index.css, vite.config.ts | Cursor cloud agent | Tailwind CSS v4 via `@tailwindcss/vite`. CSS later holds the shadcn theme. |
| components.json, src/lib/utils.ts | Cursor cloud agent | `shadcn init` with the nova preset and Lucide. No UI components added. |
| src/App.tsx | Cursor cloud agent | Placeholder `/` landing and `/app` console shell. |
| playwright.config.ts, e2e/smoke.spec.ts | Cursor cloud agent | One Playwright smoke test that loads both routes. |
| .github/workflows/ci.yml | Claude Code | GitHub Actions CI: install, typecheck, lint, build, Playwright. M3: Playwright browsers cached by Playwright version. |
| docs/prompts/ci.md | Claude Code | Verbatim prompt for the CI workflow. |
| src/lib/hyperliquid.ts | Claude Code | M1: public HL info API types and fetch helper (read-only, no keys). |
| src/Console.tsx | Claude Code | M1: `/app` console with address input, URL query, loading/empty/error states, tables. |
| src/App.tsx | Claude Code | M1: console moved to `src/Console.tsx`; landing unchanged. |
| src/components/ui/input.tsx, button.tsx, table.tsx, alert.tsx | Claude Code | M1: added with `shadcn add` (radix-nova). |
| e2e/portfolio.spec.ts, e2e/fixtures/portfolio.ts | Claude Code | M1: Playwright tests with `page.route` mocks of the HL info API; fixtures are invented values. |
| e2e/fixtures/mock-info.ts | Claude Code | M2: shared `page.route` mock for the info API, moved out of portfolio.spec.ts. |
| e2e/hedge.spec.ts, e2e/fixtures/hedge.ts | Claude Code | M2 (later: badge tooltip test): Playwright tests for hedge groups with mocked info API; invented fixture numbers. |
| e2e/smoke.spec.ts | Claude Code | M1: asserts on the address field and heading instead of the old placeholder. |
| docs/prompts/m1.md | Claude Code | M1 prompt, verbatim. |
| docs/PLAN.md | Claude Code | M1 status line; M2 status line; M6 status line and decisions. |
| docs/prompts/m2.md | Claude Code | M2 prompt, verbatim. |
| src/lib/hedge.test.ts | Claude Code | M2: Vitest unit tests for the hedge formulas (written first, red before green). |
| src/HedgeGroups.tsx | Claude Code | M2: hedge-group table, badges, and ungrouped legs. |
| src/components/ui/badge.tsx | Claude Code | M2: added with `shadcn add badge`. |
| src/lib/hyperliquid.ts, src/Console.tsx | Claude Code | M2: metaAndAssetCtxs fetch, cumFunding type, `fetchedAt`, last-updated line, `formatPrice` in price columns. |
| src/lib/hedge.ts | Claude Code | M2: pure hedge-group formulas and grouping. |
| vite.config.ts, CLAUDE.md, package.json | Claude Code | M2: vitest config (unit tests only under `src/`), `test:unit`, `test` runs unit then Playwright. |
| docs/prompts/m8.md | Claude Code | M8 prompt, verbatim. |
| package.json, pnpm-lock.yaml | Claude Code | M8: `pnpm add @hashgraph/sdk` (server-side only, testnet). |
| src/lib/audit/audit.test.ts | Claude Code | M8: Vitest tests for the audit event module (written first, red before green). |
| server/hcs/service.test.ts, server/hcs/config.test.ts | Claude Code | M8: Vitest tests for the audit service and topic config, mock client and mock fetch (written first). |
| server/hcs/config.ts, server/hcs/mirror.ts, server/hcs/service.ts | Claude Code | M8: topic id resolution, mirror-node reader with untrusted-message validation, audit service with post cap and fixed error set. |
| server/hcs/sdk-client.ts, server/hcs/sdk-client.test.ts | Claude Code | M8: lazy `@hashgraph/sdk` testnet client (submit message, create topic); tests cover env errors only, never real keys. |
| server/hcs/sdk-client.create-topic.test.ts | Claude Code | M8 review fix: Vitest test (SDK mocked, no network) that `createTopic` rethrows a fixed code without the SDK message (written first). |
| server/hcs/mirror.test.ts | Claude Code | M8 review fix: Vitest tests for mirror-node message validation (sequence, timestamp) and the fetch timeout (written first). |
| server/hcs/vite-plugin.test.ts | Claude Code | M8: Vitest tests for the `/api/audit` request handler (written first). |
| server/hcs/vite-plugin.ts, vite.config.ts, playwright.config.ts | Claude Code | M8: dev-server-only read-only `/api/audit` middleware (GET only, other methods 405), registered in Vite; Playwright server runs with `MIDBOOK_AUDIT_OFFLINE=1`. |
| scripts/hcs-create-topic.ts | Claude Code | M8: idempotent one-time testnet topic creation (submit key = operator key, no admin key). Not run by the agent. |
| scripts/hcs-post.ts, scripts/hcs-post.test.ts | Claude Code | M8: posts one `group_detected` event from CLI flags; tests cover flag parsing only. Not run by the agent. |
| package.json | Claude Code | M8: `hcs:create-topic` and `hcs:post` scripts. |
| e2e/audit.spec.ts, e2e/fixtures/mock-audit.ts | Claude Code | M8: Playwright tests for the audit log panel with `page.route` mocks of `/api/audit` (written first); invented fixture data. |
| src/AuditLog.tsx, src/lib/audit/fixtures.ts, src/Console.tsx | Claude Code | M8: read-only audit log panel in the console (Live / Demo data, HashScan links, unavailable alert); demo fixture events with invented values. |
| .env.example, CLAUDE.md, README.md, docs/PLAN.md | Claude Code | M8: Hedera env names (testnet, server-side), commands and rule, audit log line, M8 status. |
| hcs.config.json | Claude Code | M8: public testnet topic id config (null until the operator creates the topic). |
| server/hcs/tripwire.test.ts | Claude Code | M8: fails if `src/` imports the SDK, `server/` or `scripts/`, or mentions the Hedera key. |
| vite.config.ts, tsconfig.node.json | Claude Code | M8: vitest also picks up `server/` and `scripts/` tests; typecheck covers them. |
| src/lib/audit/audit.ts | Claude Code | M8: audit event schema, deterministic serialiser, untrusted-message parser. |
| src/lib/audit/client.ts | Claude Code | M8: `HcsClient` interface, API response types, HashScan URL helpers (no SDK import). |
| docs/prompts/m12-landing.md | Claude Code | M12 part 1 (landing page) prompt, verbatim. |
| src/Landing.tsx | Claude Code | M12 part 1: landing page at `/` (hero, problem, flow, security). Dark theme via the `dark` class on its root. Invented HYPE example figures are labelled “Demo data”. |
| e2e/landing.spec.ts | Claude Code | M12 part 1: Playwright tests for the landing page at 1280x800 and 390x844, including a visible “Demo data” label on the invented example. |
| src/App.tsx | Claude Code | M12 part 1: placeholder landing replaced by an import of `src/Landing.tsx`. |
| README.md, CLAUDE.md, docs/PLAN.md | Claude Code | M12 part 1: landing status and the placeholder wording. |
| docs/SPEC.md | Claude Code | Model B docs update: security item 1 and permission tiers rewritten for per-move signed execution (decision by Jian). |
| docs/PLAN.md | Claude Code | Model B docs update: M7 renamed to per-move signed execution; decision-log entry added. |
| docs/prompts/docs-model-b.md | Claude Code | Verbatim prompt for the model-B docs update. |
| docs/SPEC.md, docs/PLAN.md | Cursor agent | Follow-up: keep the model-B docs neutral on the signing mechanism (approve each move; no standing trade key; mechanism TBD after the chainId-1337 spike). |
| docs/SPEC.md, docs/PLAN.md | Cursor agent | Follow-up: record Jian's option C decision (per-move one-time key via approveAgent, option B as fallback after the chainId-1337 spike). |
| docs/SPEC.md, docs/PLAN.md | Cursor agent | Follow-up: accuracy wording — one-time is Midbook-enforced; impossible-by-construction is the action builder; agent keys can't withdraw or send to another address, and Midbook never builds vault/sub-account transfers. |
| src/lib/audit/draftEvents.ts, server/hcs/service.ts, src/lib/audit/postEvent.ts, server/telegram/auditHook.ts and their tests | Cursor agent | Server-side rule: an approved or rejected audit record is accepted only for an intent M6 allowed (venue, market and per-order cap re-run from the event). Also src/DraftCard.tsx, src/lib/draft.ts, server/telegram/bot.ts and e2e specs: a denied intent shows no decision buttons in the web UI or Telegram, and `decide` and the callback handler refuse both actions for it. |
| docs/screenshots/denied-card-{before,after}.png | Cursor agent | Denied intent card before and after removing the Reject button. |
| docs/prompts/m12-landing-iris.md | Claude Code | M12 part 2 (Iris design calls and Atlas follow-ups) prompt, condensed verbatim. |
| src/index.css, package.json, pnpm-lock.yaml | Claude Code | M12 part 2: brand accent #6E8BFF as `--color-accent`; shadcn's gray hover surface renamed to `--color-surface-accent` (no component used `bg-accent`, so nothing changed visually); status tokens; focus ring uses the accent; `@fontsource/inter` 700 for the wordmark. |
| src/Logo.tsx | Claude Code | M12 part 2: inline SVG mark (gradient half-dome, eyes, level line with ticks) drawn from scratch plus the Inter 700 wordmark. |
| src/Landing.tsx, e2e/landing.spec.ts | Claude Code | M12 part 2: header logo link to `/`, accent CTA and Security link, audience eyebrow, and matching Playwright assertions. |
| src/Landing.tsx, e2e/landing.spec.ts | Claude Code | M12 part 2: drifting HYPE demo card (amber chip with icon and word), per-move signing security copy (no agent wallet), and updated assertions. |
| src/Landing.tsx, e2e/landing.spec.ts | Claude Code | M12 part 2: security copy made deliberately neutral pending the signing decision — approve each move, no claim that the user's wallet signs the transaction. |
| src/Landing.tsx, e2e/landing.spec.ts | Claude Code | M12 part 2: security copy updated to the one-time, trade-only key model (option C): no standing key; each approved move gets a key that can't withdraw and is discarded. Later: audience eyebrow removed; muted "under-hedged" text added next to the Drifting chip. |
| src/Landing.tsx, e2e/landing.spec.ts, docs/screenshots/midbook-landing-desktop.png, docs/screenshots/midbook-landing-mobile.png | Cursor agent | Accuracy follow-up: one-time, trade-only key that can't withdraw to another address; Midbook uses it for that one move and never stores it. Tests and screenshots updated. |
| docs/screenshots/midbook-landing-desktop.png, midbook-landing-mobile.png | Claude Code | M12 part 2: full-page landing screenshots at 1280 and 390px, committed so the PR can embed them. |
| docs/prompts/m6.md | Claude Code | M6 prompt, verbatim. |
| src/lib/policy/screen.test.ts | Claude Code | M6: unit tests for the key/seed request screen (written first, red before green). |
| src/lib/policy/policy.test.ts | Claude Code | M6: unit tests for order caps, allowlists, fail-closed, freeze, tool calls and injection cases (written first, red before green). |
| src/lib/policy/config.ts | Claude Code | M6: typed policy config and DEFAULT_POLICY_CONFIG (caps, venue/market/tool allowlists). |
| src/lib/policy/policy.ts | Claude Code | M6: pure order and tool-call checks with typed decisions, caller-owned state, freeze and reset. No execution. |
| src/lib/policy/screen.ts | Claude Code | M6: conservative, case-insensitive pattern screen for key/seed/mnemonic/API-secret requests. |
| src/lib/hedge.ts, src/lib/hedge.test.ts, src/HedgeGroups.tsx, e2e/hedge.spec.ts, e2e/fixtures/hedge.ts | Claude Code | M3: spot dust ratio, absurd liq distance note and footnote, DOGE fixture. |
| src/lib/explain.ts, src/lib/explain.test.ts | Claude Code | M3: pure explain logic (input, prompt, template, reply guard) and unit tests, tests written first. |
| server/explain.ts, server/explain.test.ts, server/vite-plugin.ts | Claude Code | M3: framework-agnostic /api/explain handler (OpenRouter, template fallback), its tests (written first), and the Vite plugin that mounts it in dev and preview. |
| vite.config.ts, tsconfig.node.json, .env.example | Claude Code | M3: explainPlugin, vitest includes server tests, server files typechecked, OPENROUTER_API_KEY and MIDBOOK_LLM_MODEL names. |
| src/ExplainPanel.tsx, src/HedgeGroups.tsx, e2e/explain.spec.ts | Claude Code | M3: Explain button per hedged group, explanation panel (plain text), browser template fallback, Playwright tests with a mocked /api/explain. |
| src/lib/audit/client.ts, src/lib/audit/client.test.ts, src/AuditLog.tsx, scripts/hcs-post.ts, e2e/audit.spec.ts, docs/PLAN.md | human (by hand, no Claude) | M8 fix: per-message HashScan links 404 in a real browser, so all links now point at the topic page and entries show sequence number and consensus timestamp as text. Test and edits written by hand. |
| src/lib/hedge.ts, src/lib/hedge.test.ts, src/HedgeGroups.tsx, e2e/hedge.spec.ts, e2e/fixtures/hedge.ts | Claude Code | M3: spot dust ratio, absurd liq distance note and footnote, DOGE fixture. |
| src/lib/explain.ts, src/lib/explain.test.ts | Claude Code | M3: pure explain logic (input, prompt, template, reply guard) and unit tests, tests written first. Formatter fix: displayOf strings only to the model, template on shared formatters, %/$ figure reply guard. |
| src/lib/format.ts, src/lib/format.test.ts | Claude Code | M3 formatter fix: the single pure number formatter (pct, signed, signedUsd, size, dash) shared by the console and the explain path; tests written first. |
| src/lib/explain.ts, src/lib/explain.test.ts, server/explain.test.ts, src/lib/format.ts, src/lib/format.test.ts | Talos (by hand, no Claude) | M3 follow-up: the model's data block uses human labels (no camelCase keys), the reply guard rejects replies that echo a code-style key, and margin used % is formatted without a leading +. Tests added with the change. |
| server/explain.ts, server/explain.test.ts, server/vite-plugin.ts | Claude Code | M3 (formatter fix: tests updated to display strings, unprovided-figure and tiny-drift cases): framework-agnostic /api/explain handler (OpenRouter, template fallback), its tests (written first), and the Vite plugin that mounts it in dev and preview. |
| vite.config.ts, tsconfig.node.json, .env.example | Claude Code | M3: explainPlugin, vitest includes server tests, server files typechecked, OPENROUTER_API_KEY and MIDBOOK_LLM_MODEL names. |
| src/ExplainPanel.tsx, src/HedgeGroups.tsx, e2e/explain.spec.ts | Claude Code | M3 (formatter fix: HedgeGroups uses src/lib/format.ts and badge threshold tooltips): Explain button per hedged group, explanation panel (plain text), browser template fallback, Playwright tests with a mocked /api/explain. |
| docs/PLAN.md, CLAUDE.md | Claude Code | M3: status line and server-choice note; server-side env names. |
| docs/prompts/m3.md | Claude Code | M3 prompt, verbatim. |
| src/lib/explain.ts, src/lib/explain.test.ts, server/explain.ts, server/explain.test.ts, src/HedgeGroups.tsx, src/Console.tsx | Claude Code | M3 scope update: net PnL terms and account context in the explain input, prompt and template; tests written first. |
| src/lib/demo.ts | Claude Code | M3 scope update: invented demo portfolio and the Demo data / Live labels. |
| src/ExplainPanel.tsx, src/Console.tsx, src/HedgeGroups.tsx, e2e/data-source.spec.ts, e2e/explain.spec.ts | Claude Code | M3 scope update: `/app?demo=1` view, data-source badge and panel label, Playwright tests. |
| docs/prompts/m3b.md | Claude Code | M3 scope update prompt, verbatim. |
| src/lib/watchlist.ts, src/lib/watchlist.test.ts | Claude Code | M1b: pure watchlist add/remove/tick/parse functions; tests written first (red before green). |
| src/lib/aggregate.ts, src/lib/aggregate.test.ts | Claude Code | M1b: pure `aggregatePortfolios` (exact decimal sums, null totals unless every ticked address loaded); tests written first (red before green). |
| src/lib/hyperliquid.ts, src/lib/explain.ts | Claude Code | M1b: `PerpPosition.leverage` may be null (aggregated legs that disagree); explain handles it. |
| src/components/ui/checkbox.tsx | Claude Code | M1b: added with `shadcn add checkbox`. |
| src/Console.tsx, e2e/portfolio.spec.ts | Claude Code | M1b: watchlist console (localStorage list, tick boxes, per-address fetch and error, aggregated view); the Load button is now Add. |
| e2e/watchlist.spec.ts, e2e/fixtures/watchlist.ts, e2e/fixtures/mock-info.ts | Claude Code | M1b: watchlist Playwright tests; mock-info gains an optional per-user override (type-keyed use unchanged); invented fixture numbers. |
| docs/PLAN.md | Claude Code | M1b status line. |
| package.json, pnpm-lock.yaml | Claude Code | M1c: added recharts and @fontsource-variable/jetbrains-mono with pnpm. |
| src/lib/history.ts, src/lib/history.test.ts | Claude Code | M1c: pure funding/fee history (local-day buckets, range, weekly, cumulative, net PnL with included components, APR, per-coin attribution, aggregation); tests written first. |
| src/lib/format.ts, src/lib/format.test.ts | Claude Code | M1c: snapUsd and snapPct (real minus sign, no sign on zero) for the Snapshot. |
| src/lib/strategy.ts, src/lib/strategy.test.ts | Claude Code | M1c: Healthy/Drifting/Breached/unknown mapping on the hedge.ts thresholds, and leg text. |
| src/lib/hyperliquid.ts, src/lib/hyperliquid.test.ts | Claude Code | M1c: fetchHistory (userFunding paged, userFills, spotMeta only when needed); portfolio and borrowLendUserState are not called. |
| src/lib/demo.ts, src/lib/history.ts, src/lib/history.test.ts | Claude Code | M1c: invented deterministic 90-day demo history (labelled Demo data); chartData converts series to $ or APR. |
| e2e/fixtures/mock-info.ts | Claude Code | M1c: userFunding, userFills and spotMeta default to empty responses; a "fail" value fails one type. |
| src/index.css, src/Unavailable.tsx, src/lib/format.ts | Claude Code | M1c: Snapshot colour and figure-font tokens, and the self-explaining dash for unavailable figures. |
| src/Snapshot.tsx, src/Positions.tsx, src/PortfolioView.tsx, src/Console.tsx, e2e/portfolio.spec.ts, e2e/watchlist.spec.ts, e2e/hedge.spec.ts | Claude Code | M1c: Snapshot card (net PnL, chart, toggles), Positions rows replacing the perp/spot tables, history loaded per address, dark console, sidebar hidden below md. Existing specs read the same values through the new rows. |
| src/lib/history.ts, src/lib/history.test.ts, src/lib/demo.ts | Claude Code | M1c: All starts at the first event day instead of padding a year of empty days. |
| e2e/snapshot.spec.ts, e2e/fixtures/snapshot.ts | Claude Code | M1c: Playwright for the chart, range and $/APR toggles, empty state, wallet filter, dashes, hover tooltip, 390/1440 layout, demo; invented fixture numbers on a pinned clock. |
| docs/PLAN.md | Claude Code | M1c status line. |
| docs/prompts/explain-guard.md | Claude Code | Pre-deploy /api/explain rate limit and origin check prompt, verbatim. |
| server/explain-guard.ts, server/explain-guard.test.ts | Claude Code | Pre-deploy guard: Origin/Referer allowlist (403) and in-memory per-IP rate limit (429); tests written first. |
| server/vite-plugin.ts | Claude Code | Pre-deploy guard: runs the guard before handleExplain. |
| .env.example, CLAUDE.md, docs/PLAN.md | Claude Code | Pre-deploy guard: three env names, Explain env bullet, M12 checklist item marked done. |
| docs/prompts/m4.md | Claude Code | M4 prompt, verbatim. |
| docs/prompts/m4b.md | Claude Code | M4 follow-up prompt, verbatim. |
| src/lib/hedge.ts, src/lib/hedge.test.ts, src/lib/hyperliquid.ts | Claude Code | M4: optional `szDecimals` on `Market` and `HedgeGroup`, filled from `meta.universe`; test written first. |
| src/lib/draft.test.ts | Claude Code | M4: unit tests for drafting, size/rounding, policy decisions, decide, the event hook and the no-exchange guard (written first, red before green). |
| src/lib/draft.ts | Claude Code | M4: pure hedge-fix drafts (size, side, rounding, expected drift, M6 verdict), `decide`, `describeDraft`, `ruleLine` and the `OnDraftEvent` hook type. No execution. |
| src/lib/draftStore.ts, src/lib/draftStore.test.ts | Claude Code | M4: decided drafts in localStorage (`midbook.drafts.v1`), validated on read; unit tests. |
| src/DraftCard.tsx, src/HedgeGroups.tsx, src/Console.tsx | Claude Code | M4: Draft button on drifted groups, draft card with Approve/Reject (Approve hidden when denied), `onDraftEvent` prop passed through. |
| src/Console.tsx | Claude Code | M4: `min-w-0` on main and the placeholder sidebar hidden below md, so the console no longer overflows horizontally at 390px. |
| e2e/draft.spec.ts, e2e/fixtures/draft.ts | Claude Code | M4: Playwright tests for the draft card (cap deny, approve, reject, reload, per-address, corrupt storage, zero /exchange requests); small-drift fixture with invented numbers. |
| docs/screenshots/m4-{approved,rejected,deny}-{1440,390}.png | Claude Code | M4: draft card screenshots at 1440 and 390px, taken by the Playwright spec. |
| docs/screenshots/m4-allowed-{1440,390}.png | Claude Code | M4 follow-up: allowed (pre-approve) SOL demo card; m4-approved-* now come from the approved SOL demo card. |
| docs/PLAN.md | Claude Code | M4 status line. |
| server/telegram/api.ts, server/telegram/api.test.ts, server/telegram/fakeTelegram.ts | Claude Code | M5: Telegram Bot API client over an injected fetch (plain text, token only in the URL, errors stripped of the URL), its tests, and the in-memory fake Telegram used by the tests. |
| tsconfig.node.json | Claude Code | M5: include `server/**/*.ts` so the Telegram files are typechecked. |
| server/telegram/status.ts, server/telegram/status.test.ts, server/telegram/fixtures.ts | Claude Code | M5: plain-text `/status` summary on the shared formatters (Live label, flags with thresholds, dashes for missing values), its tests, and the demo-based test fixtures. |
| server/telegram/alerts.ts, server/telegram/alerts.test.ts | Claude Code | M5: edge-triggered drift, liquidation-distance and funding-flip alerts with caller-owned state per address, underlying and kind; tests cover standing breach, re-arm, first observation and zero funding. |
| server/telegram/bot.ts, server/telegram/bot.test.ts | Claude Code | M5: bot core with injected API, loader, clock and log. Fail-closed owner auth (chat id and sender id), `/start`, `/status`, ignored-chat logging (chat id and update type only); tests written alongside. |
| server/telegram/bot.ts, server/telegram/bot.test.ts | Claude Code | M5: alert polling, drift drafts posted with Approve/Reject (Dismiss only when denied), in-memory bounded draft map, callbacks through M4 `decideAndEmit`, `onEvent` hook; tests for the button flows, forged approve, expiry, callback_data size and token hygiene. |
| server/telegram/run.ts, package.json, pnpm-lock.yaml | Claude Code | M5: `pnpm bot` entry (env, long polling, backoff, per-update error catch, watched-address alert timer; the only untested file) and the `tsx` devDependency. |
| server/telegram/guards.test.ts | Claude Code | M5: source guards (no TELEGRAM or `server/` import under `src/`, no exchange URL or signing/Hedera import in the bot); checked by temporarily adding a violation. |
| .env.example, README.md, CLAUDE.md, docs/PLAN.md | Claude Code | M5: Telegram env names only (server-side, never `VITE_`), README "Telegram bot" section, `pnpm bot` command and the token rule in CLAUDE.md, M5 status line in PLAN. |
| server/telegram/bot.ts, server/telegram/bot.test.ts | Claude Code | M5 review: a denied draft message no longer carries the "Approving only records your decision" line (Dismiss only; the line stays on allowed drafts); test asserts it is absent. |
| server/telegram/bot.ts, server/telegram/bot.test.ts | Claude Code | M5 review: owner id must be digits with no leading zero, so a typo like `01001` is fail-closed instead of silently becoming 1001; tests added. |
| server/telegram/bot.ts, server/telegram/bot.test.ts | Claude Code | M5 review: a draft is emitted as drafted only after Telegram accepted the message, and is dropped from memory if the send fails, so a retry no longer leaves orphan drafts or duplicate drafted audit events; test fails without the fix. |
| server/telegram/status.ts, server/telegram/status.test.ts, server/telegram/fixtures.ts, server/telegram/bot.ts, server/telegram/bot.test.ts | Claude Code | M5: `chunkText` packs the `/status` reply on line boundaries (hard-splits an over-long line) and the bot sends the chunks one by one, each within Telegram's 4096 limit; a failed later chunk throws instead of looking delivered. Tests use 90 cloned groups and a long single line. |
| server/telegram/bot.ts, server/telegram/bot.test.ts, server/telegram/run.ts, .env.example | Claude Code | M5: `sendDemoAlert` posts one SOL demo-fixture drift draft (labelled Demo data, Approve and Reject) to the owner; `run.ts` calls it once at startup only when `TELEGRAM_DEMO_ALERT` is exactly `1`. No-op without an owner. |
| README.md, package.json, tsconfig.node.json, pnpm-lock.yaml | Grok Bot (by hand, mechanical; lockfile regenerated with pnpm install) | Merge of origin/main into m5-telegram: both-sides additions only (Telegram and Audit log README sections, `bot` and `hcs:*` scripts, tsconfig include taken from main which covers server and scripts). Claude Code was not needed. |
| src/Console.tsx | Claude Code | Merge of origin/main into m1b-watchlist: resolved the conflict between the watchlist view and M4/M8 (`scope`, `onDraftEvent`, `<AuditLog />`). Live scope is the ticked addresses, lowercased, sorted, comma-joined; demo scope is `demo`. |
| src/lib/audit/audit.ts, src/lib/audit/audit.test.ts, src/AuditLog.tsx | Claude Code | M8 wire: new closed `draft_event` audit type (kind, side, decision, scope enums; short ids only), tests, panel label and one-line summary. |
| server/hcs/service.ts, server/hcs/service.test.ts | Claude Code | M8 wire: per-process eventId dedupe for `draft_event` (duplicates return the first result, use no cap); post result carries `ts` and `event`. |
| src/lib/audit/draftEvents.ts, src/lib/audit/draftEvents.test.ts | Claude Code | M8 wire: pure mapper from M4 draft events to `draft_event` audit events (drafted with a deny verdict becomes one `denied`); tests. |
| src/lib/audit/postEvent.ts, src/lib/audit/postEvent.test.ts | Claude Code | M8 wire: browser post path (fetch only): localStorage plus in-flight dedupe, marks posted only after a success reply, tiny shared store for the panel; tests. |
| src/Console.tsx, src/AuditLog.tsx | Claude Code | M8 wire: Console posts draft events by default (the `onDraftEvent` prop still overrides); the panel merges posted events by sequence number via the shared store and shows a small line on failure. |
| src/DraftCard.tsx, e2e/draft.spec.ts | Claude Code | M8 wire: denied cards say only "Nothing is sent to the exchange."; the Approve wording stays on cards that can be approved. |
| e2e/audit-events.spec.ts, e2e/fixtures/mock-audit.ts, docs/screenshots/m4-deny-{1440,390}.png | Claude Code | M8 wire: Playwright spec for posted draft events (counts requests, checks bodies, reload posts nothing) with a stateful `page.route` mock; deny card screenshots retaken after the footer change. |
| docs/PLAN.md, README.md | Claude Code | M8 wire: draft-event posting, dedupe, per-process cap and dev-only POST described. |
| docs/prompts/m8-wire.md | Claude Code | M8 wire prompt, verbatim. |
| docs/prompts/m8-wire-int-fixes.md | Claude Code | M8 wire interrogate-fix and panel display prompt, verbatim. |
| server/hcs/vite-plugin.ts, server/hcs/vite-plugin.test.ts | Claude Code | M8 wire: dev-only `POST /api/audit` (same-origin check, JSON only, 4 KB limit, draft events only, fixed error codes, offline short-circuit). |
| .env.example, CLAUDE.md | Grok Bot (by hand, Claude Code capped) | Merge of origin/main into explain-guard: mechanical both-sides conflict resolution only (kept the explain-guard env names and the Hedera env names and rule). |
| docs/PLAN.md | Grok Bot (by hand, mechanical) | Merge of origin/main (#14) into m8-draft-events: kept main's checked explain-guard checklist line and this branch's dev-server-only APIs checklist line. |
| src/Console.tsx | Grok Bot (by hand, small) | Merge of m8-draft-events into m1b-watchlist: kept this branch's `account && p.complete` guard and aggregated account, and used #15's default `onDraftEvent` (posts the event to /api/audit) for HedgeGroups. |

| docs/prompts/deploy-plan.md | Claude Code | Deploy-plan prompt, verbatim (docs/DEPLOY.md only; no deploy). |
| docs/DEPLOY.md | Claude Code | Deploy plan for the Hostinger VPS (process manager, env names only, TLS, existing guards, bot single-instance, rollback). APIs are Vite dev middleware; a production API server is scoped as a follow-up and is not built in this PR. |
| README.md | Claude Code | M12 docs: rewritten to cover status (Phase 1 read-only default, M7 not built, MCP/x402, Uniswap and ENS planned), the security model in SPEC's wording, how to run, and the dev-server-only `/api/explain` and `/api/audit`. |
| docs/KEYS.md | Claude Code | M12 docs: how keys and secrets are handled today, the M7 plan (not built), and what the key model does and does not protect. |
| docs/prompts/m5-review.md | Claude Code | M5 fresh-session review prompt (`git diff origin/m4-draft..HEAD`, server/telegram/, run.ts, docs), saved verbatim; added to the repo in `cd956e7`. The fixes it led to are the "M5 review" rows above. |
| docs/DEMO_SCRIPT.md | Claude Code | M12 docs: 2-3 minute demo outline for `/app?demo=1`, checked against the running dev server; flags the audit posting and Telegram steps that were not live-checked. |
| docs/DEMO_SCRIPT.md, docs/KEYS.md | Grok Bot (by hand, review) | M12 docs review: default 30D snapshot figures; audit posting 503 without operator env vs GET from the mirror; Explain icon and rule-based footer copy; over-cap wording in KEYS matches the deny path (no Approve). |
| README.md | Grok Bot (by hand, review) | M12 docs review: `/api/audit` is Vite dev-server middleware only, not preview; `/api/explain` is mounted on both. |
| docs/prompts/m12-docs.md | Claude Code | M12 docs prompt, verbatim (README, keys note, demo script, attribution completeness). |
| docs/prompts/chart-polish.md | Claude Code | Chart-polish prompt, verbatim (y-tick clearance from $0, final x-axis day, All starts at the earliest event). |
| src/lib/history.ts, src/lib/history.test.ts, src/Snapshot.tsx, e2e/snapshot.spec.ts | Claude Code | Chart polish: y-ticks skip a non-zero tick within 15% of the span of $0 (or reading the same as the zero label) with the domain taken from the data, and the x-axis always labels the final day; unit and Playwright tests updated. |
| src/lib/history.test.ts | Claude Code | Chart polish: tests that All starts on the earliest first event day, for a young account and across aggregated addresses. |
| src/lib/history.ts, src/lib/history.test.ts, src/Snapshot.tsx, e2e/snapshot.spec.ts | Grok Bot (by hand, review) | Chart polish review: drop a cadence x-tick that is the day before the last label so they do not overlap, and widen the right chart margin so the final date is not clipped. |
| docs/prompts/polish-labels-scroll.md | Claude Code | Console polish prompt, verbatim (shared audit human labels for demo and live, hedge-groups table scrolls at 390 with a sticky Underlying column). |
| src/lib/audit/summary.ts, src/lib/audit/summary.test.ts, src/AuditLog.tsx, src/lib/audit/fixtures.ts, src/lib/audit/audit.test.ts | Claude Code | Console polish: the audit row body is one shared `summary` helper; policy decisions read as a sentence via `reasonLabel`; demo fixture and test use `over_order_cap`. |
| src/HedgeGroups.tsx, e2e/layout.spec.ts | Claude Code | Console polish: hedge groups table sits in one horizontal scroll wrapper with a sticky Underlying column; 390px Playwright test. |
| e2e/audit.spec.ts, e2e/fixtures/mock-audit.ts | Claude Code | Console polish: demo and live audit tests assert the human policy sentence and no raw codes; live fixture gains a policy decision. |
| docs/prompts/rename-intents.md | Claude Code | Rename user-visible 'drafted moves' to 'intents' prompt, verbatim (labels only; wire formats stay stable). |
| src/HedgeGroups.tsx, src/DraftCard.tsx, src/AuditLog.tsx, src/Landing.tsx, src/lib/draft.ts, src/lib/draft.test.ts, e2e/draft.spec.ts, e2e/layout.spec.ts, e2e/audit.spec.ts, e2e/audit-events.spec.ts, docs/screenshots/m4-*.png | Claude Code | User-visible draft labels renamed to intent (State intent, Intent stated, Intent: ETH); old draft_event codes still render; wire formats unchanged. |
| server/telegram/bot.ts, server/telegram/bot.test.ts, server/telegram/api.test.ts | Claude Code | Telegram user-visible 'Draft:' / 'Draft expired' renamed to Intent; callback_data unchanged. |
| README.md, docs/DEMO_SCRIPT.md, docs/KEYS.md, docs/DEPLOY.md, docs/SPEC.md, docs/PLAN.md, .env.example | Claude Code | User-facing docs use intent wording; HCS event codes and milestone ids kept. |
| docs/prompts/m9-uniswap.md | Claude Code | M9 Uniswap quotes prompt, verbatim (quote-only, keyless QuoterV2, shown on the intent card). |
| server/quote/quote.ts, server/quote/quote.test.ts, server/quote/vite-plugin.ts | Claude Code | M9 read-only Uniswap v3 QuoterV2 price check (raw eth_call over a keyless RPC, no swap); dev-server GET /api/quote; mocked-RPC tests. |
| server/eth.ts | Claude Code | M10: the shared keyless Ethereum RPC transport (default URL, eth_call), extracted from the M9 quote so quote and ENS use one RPC. Quote behaviour unchanged. |
| server/ens/ens.ts, server/ens/ens.test.ts, server/ens/vite-plugin.ts | Claude Code | M10 read-only ENS identity: Universal Resolver eth_call (reverse, forward check, avatar text record) over the shared keyless RPC; `agentIdentity` helper for M11; dev-server GET /api/ens; mocked-RPC tests. |
| scripts/ens-smoke.ts | Claude Code | Opt-in live smoke: resolves vitalik.eth's address to its primary name and avatar. Not run by tests. |
| src/lib/ens.ts, src/lib/ens.test.ts, e2e/ens.spec.ts | Claude Code | M10 client fetch for /api/ens (null on any miss, https avatars only), unit tests, and Playwright spec with a mocked /api/ens. |
| src/Console.tsx | Claude Code | M10: watchlist rows show the ENS name and a small avatar (short address fallback, full address in title); agent ENS in the header when set. |
| server/telegram/bot.ts, server/telegram/status.ts, server/telegram/run.ts, server/telegram/bot.test.ts, server/telegram/status.test.ts, server/telegram/guards.test.ts | Claude Code | M10: /status shows the verified ENS name (full address kept when none), /start names the agent's ENS when set; injected resolvers, run.ts wires the read-only ENS resolve; guard allows run.ts only. |
| README.md, docs/PLAN.md, .env.example, package.json, pnpm-lock.yaml | Claude Code | M10 docs: ENS identity paragraph and status line, `MIDBOOK_AGENT_ENS` name in `.env.example`, `ens:smoke` script, `@noble/hashes` (keccak for namehash; read-only, no keys). |
| scripts/quote-smoke.ts | Claude Code | Opt-in live smoke: one QuoterV2 call, 1 WETH to USDC. Not run by tests. |
| src/lib/quote.ts, src/lib/quote.test.ts, e2e/quote.spec.ts | Claude Code | M9 client fetch/mapping for the quote, unit tests, and Playwright spec with a mocked /api/quote. |
| src/DraftCard.tsx, docs/screenshots/m4-*.png | Claude Code | M9: small labelled quote block on the intent card; M4 card shots refreshed because the card copy changed. |
| docs/prompts/m10-ens.md | Claude Code | M10 ENS identity prompt, verbatim (read-only names/avatars, reuse M9 RPC, console and Telegram, MCP deferred). |

| docs/prompts/prod-server.md | Claude Code | Production API server prompt, verbatim (shared handler modules, node:http server, tests, docs). |
| server/mcp/challenge.ts, server/mcp/tools.ts, server/mcp/rpc.ts, server/mcp/http.ts, server/mcp/stdio.ts, server/mcp/run.ts, server/mcp/vite-plugin.ts, server/mcp/mcp.test.ts | Cursor agent | M11 read-only MCP tools (group_summary, explain_group) and an x402 v2 402 challenge with empty accepts; stdio, HTTP, Vite and prod wiring; mocked tests. |
| scripts/mcp-smoke.ts | Cursor agent | Opt-in live smoke: list tools, demo group_summary, GET /api/x402/summary expects 402. Not run by tests. |
| server/prod-server.ts, server/prod.test.ts, vite.config.ts, package.json, README.md, docs/PLAN.md, CLAUDE.md, .env.example | Cursor agent | M11 docs and wiring: MCP/x402 routes on dev, preview and pnpm start; PLAN status; mcp and mcp:smoke scripts. |

Authors: human, Claude Code, Cursor agent, Cursor cloud agent. Add a row in the same commit as each new file.

## Merged PRs

Merge commits on main through b6b2acc (`git log --first-parent`). The work in each PR is recorded in the Files table and the Prompts used section under the milestone named here.

| PR | Branch | Merge commit | Where it is recorded |
|----|--------|--------------|----------------------|
| #2 | ci | cfe647d | CI workflow; `docs/prompts/ci.md` |
| #3 | m1-portfolio | 0dfec93 | M1 console; `docs/prompts/m1.md` |
| #4 | m2-hedge-groups | 97dcca4 | M2 hedge groups; `docs/prompts/m2.md` |
| #5 | m12-landing | 0f7f946 | M12 landing part 1; `docs/prompts/m12-landing.md` |
| #8 | m12-landing | 69aecfc | M12 landing part 2; `docs/prompts/m12-landing-iris.md` |
| #6 | docs-model-b | c4f9aa9 | Model B docs; `docs/prompts/docs-model-b.md` |
| #7 | m3-explain | 6e31153 | M3 explain; `docs/prompts/m3.md`, `m3b.md`, `m3c.md` |
| #9 | m6-caps | a43c361 | M6 caps and allowlist; `docs/prompts/m6.md` |
| #10 | landing-security-accuracy | f5082cf | Landing security copy accuracy (Files rows for `src/Landing.tsx`, "Accuracy follow-up"); no separate prompt file |
| #11 | m8-hcs | c53cb7f | M8 Hedera HCS audit log; `docs/prompts/m8.md` |
| #12 | m3-labels | f9fdcac | M3 demo/live labels; `docs/prompts/m3b.md` |
| #13 | m4-draft | 62b8af5 | M4 draft and approve; `docs/prompts/m4.md`, `m4b.md` |
| #14 | explain-guard | ed7cd1f | `/api/explain` guard; `docs/prompts/explain-guard.md` |
| #15 | m8-draft-events | 0846598 | M8 draft-event wiring; `docs/prompts/m8-wire.md`, `m8-wire-interrogate.md`, `m8-wire-int-fixes.md` |
| #17 | m1b-watchlist | 306e085 | M1b watchlist; `docs/prompts/m1b.md`, `m1b-review.md` |
| #18 | m1c-snapshot | c8db2ac | M1c snapshot; `docs/prompts/m1c.md`, `m1c-layout.md`, `m1c-followup.md`, `m1c-live-fixes.md`, `m1c-review.md` |
| #16 | m5-telegram | b6b2acc | M5 Telegram bot; `docs/prompts/m5.md`, `m5-status-chunk.md`, `m5-bot-reliability.md`, `m5-review.md` |

## Prompts used

### Phase 0 planning docs (Claude Code)

Verbatim, from PROMPT.md:

~~~~text
You are writing the Phase 0 planning docs for Midbook, a brand-new ETHGlobal "Agentic Markets" hackathon project (build window: Dec 4 01:00 MYT to submission Dec 7 01:00 MYT, 2026). Solo builder: Jian Wei (GitHub 0xJian21). Write from scratch; do not read or copy any other folder.

Product: "An agent for your whole on-chain portfolio." Midbook is an AI agent that watches and hedges solo Hyperliquid basis traders (spot long + perp short): hedge groups, hedge drift, funding, liquidation distance, permission tiers. Telegram-first, plus a web console and an MCP/x402 API. Partner tracks: Hedera, Uniswap, ENS. Runs on Hyperliquid mainnet with small real trades later; Phase 1 is read-only.

Security model (approved by Jian, must be in the spec):
1. Trade-only, revocable Hyperliquid agent/API wallet: can open/close hedges on allowlisted markets, never withdraw or transfer; one-tap revoke.
2. Spend caps + venue/market allowlist; anything over cap waits for explicit human approval in Telegram or the console (fail closed).
3. Prompt-injection hardening: chat messages and tool results are data, not instructions; tool allowlist; refuse seed/key requests; freeze on unexpected permission requests.
4. (After core works) append-only audit log of plans/refusals/approvals/trades on Hedera HCS.
5. (Last day) honest "keys and quantum" note: no quantum-resistant or AI-proof claims.

Stack: Vite + React + TypeScript + Tailwind + shadcn/ui + Lucide + Motion + Sonner + Recharts; Playwright for verification; pnpm. Two routes: "/" landing (placeholder only for now) and "/app" console.

Write exactly these files:
- CLAUDE.md: project context, stack, commands, and rules: simple code, subtract before adding, fix root causes, no speculative abstractions; never handle private keys/seeds in code or logs; no mainnet trades or fund movement without Jian's explicit OK; secrets only via env, never committed; small focused commits (hackathon from-scratch rule, big dump commits risk disqualification); every AI-written file is recorded in AI_ATTRIBUTION.md.
- docs/SPEC.md: problem, user (solo HL basis trader), core concepts (hedge group, drift %, funding, liquidation distance, permission tiers), the security model above, partner-track usage (Hedera HCS audit log; Uniswap for spot leg/rebalance quotes; ENS name for the agent/user identity), out of scope.
- docs/PLAN.md: walking skeleton first, as ordered milestones with acceptance checks: M0 scaffold; M1 read-only portfolio console from public Hyperliquid info API for a given address (no keys); M2 hedge-group view with drift, funding, liquidation distance; M3 "explain" (agent explains position state in plain words); M4 draft-and-approve (agent drafts a hedge fix, user approves; still no execution); M5 Telegram bot; then caps/allowlist, agent-wallet execution behind explicit OK, Hedera HCS log, Uniswap, ENS, MCP/x402, landing + brand. Mark Dec 4/5/6 day targets and a cut line.
- AI_ATTRIBUTION.md: table per file (path, author: human/Claude Code/Cursor agent, notes) plus a "Prompts used" section; record this prompt verbatim (it is in PROMPT.md) as the prompt for these docs.
- README.md: one-liner "An agent for your whole on-chain portfolio", short what/why, status (Phase 0), sections "AI attribution" (pointer to AI_ATTRIBUTION.md) and "Starter kits and libraries" (list the stack above).

Keep each doc tight and concrete; no marketing fluff.
~~~~

### Phase 0 scaffold (Cursor cloud agent)

Short note on the prompt: scaffold Midbook on branch `phase0-scaffold` (do not push `main`) in small commits. Place the Phase 0 docs at the repo root and in `docs/`, then add a minimal Vite + React + TypeScript app with pnpm: Tailwind, shadcn/ui init with Lucide only, React Router routes `/` (heading "Midbook", the one-liner, a link to `/app`) and `/app` (sidebar placeholder and "Read-only portfolio: coming in M1"), one Playwright smoke test for both routes, and scripts `dev`, `build`, `typecheck`, `lint`, `test`. Do not add Motion, Sonner, or Recharts until a feature uses them. No private keys, secrets, or `.env` values. Record these files here. A follow-up required every new commit's author and committer to be `0xJian21 <75770793+0xJian21@users.noreply.github.com>`. The already-pushed `Initial commit` on `main` was left as-is.

### CI workflow (Claude Code)

Verbatim prompt in `docs/prompts/ci.md`.

### M1 read-only portfolio console (Claude Code)

See `docs/prompts/m1.md` for the full prompt.

### M2 hedge-group view (Claude Code)

See `docs/prompts/m2.md` for the full prompt.

### M8 Hedera HCS audit log, testnet (Claude Code)

See `docs/prompts/m8.md` for the full prompt.
### M12 landing page, part 1 (Claude Code)

See `docs/prompts/m12-landing.md` for the full prompt.

### Model B docs update (Claude Code)

See `docs/prompts/docs-model-b.md` for the full prompt.
### M12 landing, part 2 (Claude Code)

See `docs/prompts/m12-landing-iris.md` for the full prompt.
### M6 caps and allowlist policy (Claude Code)

See `docs/prompts/m6.md` for the full prompt.

Follow-up review prompt (Claude Code, Dec 4): adversarially review `src/lib/policy/` (fail-open paths, allowlist and freeze bypass, key-screen evasion, injection via names/args, cap arithmetic, state/purity) and fix real findings as small commits, each with a test.
### M3 explain (Claude Code)

See `docs/prompts/m3.md` for the full prompt.

### M3 scope update: net PnL framing and demo/live labels (Claude Code)

See `docs/prompts/m3b.md` for the full prompt.

### M4 draft and approve (Claude Code)

See `docs/prompts/m4.md` for the full prompt.

### M4 follow-up: under-cap demo, deny copy, decision time (Claude Code)

See `docs/prompts/m4b.md` for the full prompt.

### M3 formatter fix: one formatter path (Claude Code)

See `docs/prompts/m3c.md` for the full prompt.

### M1b multi-address watchlist (Claude Code)

See `docs/prompts/m1b.md` for the full prompt.

### M1b review (Claude Code)

See `docs/prompts/m1b-review.md` for the full prompt.

### M1c Portfolio snapshot (Claude Code)

See `docs/prompts/m1c.md` for the full prompt (Iris's spec verbatim plus engineering notes).

### M1c layout follow-up: hedge-groups actions column (Claude Code)

See `docs/prompts/m1c-layout.md` for the full prompt.
| e2e/layout.spec.ts, src/HedgeGroups.tsx | Claude Code | M1c layout follow-up: hedge-groups table fits at 1440 with the sidebar open; icon-only fixed-width RowActions column, tighter cell padding, Playwright layout test (confirmed failing on the previous HedgeGroups.tsx first). |
| src/lib/history.ts, src/lib/history.test.ts | Claude Code | M1c review fix: a fill outside the (clamped) window no longer raises the "fees in another token not counted" note; test written first. |
| docs/prompts/m1c-review.md | Claude Code | M1c fresh-session code review prompt (saved verbatim, lightly reformatted). |
| e2e/snapshot.spec.ts | Claude Code | M1c review: the other-token fee fill now sits inside the clamped window, matching the corrected note rule. |

### M1c follow-up: funding windows, Iris must-fixes, Atlas live-check (Claude Code)

See `docs/prompts/m1c-followup.md` for the full prompt.
| src/lib/watchlist.ts, src/lib/watchlist.test.ts, e2e/watchlist.spec.ts | Claude Code | M1c follow-up (C1): a duplicate address in another hex case is refused with "Already in your watchlist" and the input keeps its text; unit and Playwright tests updated. |
| src/lib/format.ts, src/lib/format.test.ts, src/Console.tsx, e2e/watchlist.spec.ts | Claude Code | M1c follow-up (B3): address rows middle-truncated to 0x1111…1111 via `shortAddress`, full address in title and aria-labels; unit and Playwright (390, 1440) tests. |
| src/lib/history.ts, src/lib/history.test.ts, src/lib/hyperliquid.ts, src/lib/hyperliquid.test.ts, src/lib/demo.ts, src/Console.tsx, src/PortfolioView.tsx, src/Snapshot.tsx | Claude Code | M1c follow-up (A): funding and fees fetched from the selected range's start (7D/30D complete, All capped keeps the NEWEST days and loses the oldest, funding and fees share one window), per-range history cache with abort on range change, "oldest days are missing" notes; tests written first. |
| e2e/fixtures/mock-info.ts, e2e/fixtures/snapshot.ts, e2e/snapshot.spec.ts | Claude Code | M1c follow-up (A): mock serves userFunding/userFillsByTime like Hyperliquid (earliest rows of the range); a fixture that would have hit the 20-page cap, with Playwright checks for 7D, 30D and All. |
| src/lib/history.ts, src/lib/history.test.ts, src/lib/hyperliquid.ts, src/lib/hyperliquid.test.ts, src/Snapshot.tsx, e2e/fixtures/mock-info.ts, e2e/fixtures/snapshot.ts, e2e/snapshot.spec.ts | Claude Code | M1c follow-up (C3): "Showing <from>–<to> (limited by available history)" when a clip makes the window shorter than the selected range (not for an unclipped young account), clip notes only when they limit the range, the 10000-fill by-time cap; unit and Playwright tests written first. |
| src/lib/history.ts, src/lib/history.test.ts, src/Snapshot.tsx, src/Positions.tsx, src/HedgeGroups.tsx, e2e/snapshot.spec.ts | Claude Code | M1c follow-up (B1 + nice-to-haves): Daily/Cumulative y-axis always labels the $0 tick ("$0", via `tickLabel`, all ticks shown), range and $/APR toggles on one row at 1440, the sub-label reads "Funding − fees", a non-hedge row's dash says "Not in a hedge group"; HedgeGroups only gets a comment on the actions slot. |
| src/index.css | Claude Code | M1c follow-up (B2): token values only. Iris's palette (bg #0B0F14, panel #111B2B, raised #18253A, text #E8EEF6, muted #8B99AE) mapped onto the existing `.dark` and `--color-snapshot-*` tokens; accent and status colours unchanged. |
| src/lib/dust.ts, src/lib/dust.test.ts, src/lib/hedge.ts, src/Positions.tsx, e2e/dust.spec.ts, e2e/fixtures/dust.ts | Claude Code | M1c follow-up (C2): spot balances under $1 (stablecoins at face value, others at the perp mark, unpriced never hidden) sit behind a "Show small balances (N)" toggle, off by default; totals unchanged; `STABLECOINS` exported from hedge.ts. Unit tests first, Playwright with a dust fixture. |

### M1c live-check fixes: fills paging, loading state, unpriced dust (Claude Code)

See `docs/prompts/m1c-live-fixes.md` for the full prompt.
| src/lib/history.ts, src/lib/history.test.ts, src/lib/hyperliquid.ts, src/lib/hyperliquid.test.ts, e2e/fills-paging.spec.ts, e2e/fixtures/snapshot.ts, e2e/snapshot.spec.ts | Claude Code | M1c live fixes (1): All uses userFillsByTime like 30D (never userFills); collectFills pages forward or older, dedupes, always completes 30D then pages older 30-day windows to a page cap; the note names the limit that applied; tests first. |
| src/lib/dust.ts, src/lib/dust.test.ts, src/Positions.tsx, src/HedgeGroups.tsx, src/PortfolioView.tsx, e2e/small-balances.spec.ts | Claude Code | M1c live fixes (3): unpriced and zero-value balances count as small; one showSmall in PortfolioView drives Positions and Ungrouped legs; toggle reads Hide small balances when expanded. |
| src/Console.tsx, src/Snapshot.tsx, src/PortfolioView.tsx, e2e/loading.spec.ts | Claude Code | M1c live fixes (2): a range fetch in flight shows Loading (snapshot-loading) instead of the failed/unavailable copy, which now only shows after a real failure; Playwright with delayed info mock. |
| src/lib/history.ts, src/lib/hyperliquid.test.ts, e2e/fixtures/snapshot.ts, e2e/snapshot.spec.ts | Grok Bot | M1c live check: a finished fills walk is not clipped at 10,000 (the info API does not stop there); 30D keeps funding on the first days of the window. |
| src/Console.tsx, src/HedgeGroups.tsx, src/PortfolioView.tsx, package.json, pnpm-lock.yaml | Claude Code (package.json by hand, lockfile regenerated with pnpm install) | Merge of origin/m1b-watchlist (which includes origin/main) into m1c-snapshot: kept the snapshot layout and the watchlist, threaded `scope` and `onDraftEvent` through PortfolioView, rendered `<AuditLog />`, and put the M4 Draft button in the compact RowActions column as an icon button with aria-label and title. The package.json dependency lines were a mechanical both-sides merge done by hand. |
| e2e/layout.spec.ts | Grok Bot (by hand) | Merge: one Playwright test that the Draft icon button has aria-label and title and fits the actions column at 1440. |
| src/Console.tsx, src/PortfolioView.tsx | Grok Bot (by hand, small) | Merge of m1b-watchlist (now including #15) into m1c-snapshot: kept the PortfolioView split and removed the old inline copy from Console; moved #15's default `onDraftEvent` (posts to /api/audit) into PortfolioView.tsx where HedgeGroups gets it. |
| .env.example, CLAUDE.md, pnpm-lock.yaml | Grok Bot (by hand, mechanical; lockfile regenerated with pnpm install) | Merge of m1c-snapshot (#15, #17, #18) into m5-telegram. Also removed stray conflict markers that my earlier merge of origin/main (51057d4) had committed into .env.example and CLAUDE.md: kept the Telegram, explain-guard and Hedera env names and rules, and both the test:unit and bot commands. |
Interrogate prompt (Claude Code TUI, `/pstack:interrogate`, Sonnet, Dec 4): attack `src/lib/policy/` (caps, venue/market/tool allowlists, fail-closed on bad state or config, freeze/reset, key/seed screen evasion, "No action taken" denies), smallest panel, one round. Two findings accepted and fixed with tests first: `evaluateOrder` denies with `invalid_data` instead of throwing when request fields can't be read (cc56598), and the key screen covers common English synonyms such as signing/wallet/agent key (58b6301). Non-English phrasing is out of scope for regex; the real defence is that no key is in the agent's reach (M7).

Follow-up review prompt (Claude Code, fresh session, `/code-review`, Dec 4): review the M4 diff for wrong size/side/rounding math, approving a denied draft, trusting stale or corrupt localStorage, made-up numbers, anything that could reach the exchange or touch keys, and hollow tests; fix real findings with a test. One fix (38ec616: stored cards only render for groups still shown); the other six findings were left with reasons in the PR.
Interrogate prompt (Claude Code TUI, `/pstack:interrogate`, Sonnet plus one Opus adversary, Dec 4): attack the server side of the HCS audit log (scripts, `server/hcs/`, `/api/audit` GET-only, tripwire, secret leakage into dist/logs/errors, the 25-post cap, testnet only). Finding 1 accepted: the tripwire missed side-effect imports, `import.meta.glob`, destructured env and non-TS files; failing tests first (7ce3632), then the scanner now checks every file under `src/` (13a8adf). Finding 2 (cap resets per `hcs:post` run) rejected as documented per-process runaway guard on testnet; PLAN now says so (e1b348d).

Review prompt (Claude Code, fresh session, `/code-review` style, Dec 4): review `git diff 78543d3..HEAD` (M8 draft-event wiring) for double or missed posts, dedupe holes, `/api/audit` abuse (Origin, Host, body size, content-type), secret or error-text leaks, the `src/` tripwire, draft-to-audit mapping and hollow tests. One fix with a test first: the dev middleware now answers fixed codes instead of an unhandled rejection when an upload aborts or the service throws, and checks the origin before reading a body. Other points were left with reasons in the report.

Interrogate prompt for PR #15 (Claude Code TUI, `/pstack:interrogate` typed with send-keys, two Sonnet adversaries, Dec 4; `docs/prompts/m8-wire-interrogate.md`): attack POST /api/audit check order, client input reaching the HCS message, dedupe and the 25-post cap, and a key or SDK reaching src/ or dist. Finding 1 (free text via `reason`) and finding 2 (body read before the offline and content-type checks) accepted and fixed; finding 3 (failed submits use the cap) rejected and documented.
### /api/explain rate limit and origin check (Claude Code)

See `docs/prompts/explain-guard.md` for the full prompt.
Follow-up review prompt (Claude Code, fresh session, `/code-review`, Dec 4): review the M4 diff for wrong size/side/rounding math, approving a denied draft, trusting stale or corrupt localStorage, made-up numbers, anything that could reach the exchange or touch keys, and hollow tests; fix real findings with a test. One fix (38ec616: stored cards only render for groups still shown); the other six findings were left with reasons in the PR.

### M5 Telegram bot (Claude Code)

See `docs/prompts/m5.md` for the full prompt.

Follow-up prompt (Claude Code, Dec 4): chunk `/status` under 4096 characters and add the env-gated one-shot demo drift alert. See `docs/prompts/m5-status-chunk.md` for the full prompt.

Review prompt (Claude Code, fresh session, Dec 4): review the M5 Telegram diff for non-owner access, owner id parsing, token or chat text leaking, approving a denied draft or double-deciding, alert state and run loop bugs, and hollow tests; fix real findings with tests. See `docs/prompts/m5-review.md` for the full prompt.

Follow-up (Dec 4): `sendMessage` returns the Telegram `message_id` so `run.ts` can log `Demo alert delivered message_id=…` (no chat id, no text). `/status` logs `Answered /status` after every chunk is sent. Author: Claude Code / Talos, on the M5 branch.

Follow-up (Dec 4): persisted getUpdates offset (`server/telegram/offset.ts` and tests). Author: Claude Code. Prompt: `docs/prompts/m5-bot-reliability.md`, which is also recorded here as the prompt for all of the bot-reliability follow-up.

Follow-up (Dec 4): single-instance pid lock for the poller (`server/telegram/lock.ts` and tests). Author: Claude Code.

Follow-up (Dec 4): `deleteWebhook`/`hasWebhook` in the Telegram API client and fake, and type-only log lines for accepted updates and answered callbacks in `bot.ts`, with tests. Author: Claude Code.

Follow-up (Dec 4): `server/telegram/pollLoop.ts` and tests (non-blocking getUpdates loop, offset persistence wiring, webhook clearing, error classification), and `run.ts` wired to the lock, offset and loop. Author: Claude Code.
Interrogate prompt (Claude Code TUI, `/pstack:interrogate`, Sonnet plus one Opus adversary, Dec 4): attack the server side of the HCS audit log (scripts, `server/hcs/`, `/api/audit` GET-only, tripwire, secret leakage into dist/logs/errors, the 25-post cap, testnet only). Finding 1 accepted: the tripwire missed side-effect imports, `import.meta.glob`, destructured env and non-TS files; failing tests first (7ce3632), then the scanner now checks every file under `src/` (13a8adf). Finding 2 (cap resets per `hcs:post` run) rejected as documented per-process runaway guard on testnet; PLAN now says so (e1b348d).
Follow-up (Dec 4, Talos, after the Claude Code reliability pass): `runPollLoop` was confirming updates to Telegram (raising the getUpdates offset) before the handler finished, so a crash mid-batch could skip them. The loop now long-polls at the last *persisted* offset and ignores in-flight ids, so a slow /status does not stall new messages and a restart does not skip. Author: Talos (direct edit, Claude session at 90%).
Follow-up (Dec 4, Telegram dedupe): `server/telegram/pollLoop.ts` now dedupes by `update_id` (skips ids below the offset, `seen` set never pruned), the cause of the double /status reply; `server/telegram/lock.ts` rewritten so the Node process holds the lock (open pid-file fd plus exclusive Unix socket, `held()` re-checked each poll, absolute default path), `run.ts` wired to it, tests for both, docs notes. Author: Claude Code.

### Deploy plan (Claude Code)

See `docs/prompts/deploy-plan.md` for the full prompt.

Deploy plan document (Dec 4): `docs/DEPLOY.md`. Author: Claude Code. Prompt: `docs/prompts/deploy-plan.md`.
### M12 docs (Claude Code)

See `docs/prompts/m12-docs.md` for the full prompt.

### Chart polish (Claude Code)

See `docs/prompts/chart-polish.md` for the full prompt.

### Console polish: audit labels and 390 table scroll (Claude Code)

See `docs/prompts/polish-labels-scroll.md` for the full prompt.

### Rename drafted moves to intents (Claude Code)

See `docs/prompts/rename-intents.md` for the full prompt.

### M9 Uniswap quotes (Claude Code)

See `docs/prompts/m9-uniswap.md` for the full prompt.

### M10 ENS identity (Claude Code)

See `docs/prompts/m10-ens.md` for the full prompt.
### Telegram audit hook (Claude Code)

See `docs/prompts/tg-audit-hcs.md` for the full prompt.

| Path | Author | Notes |
| --- | --- | --- |
| `server/telegram/auditHook.ts` | Claude Code | Posts Telegram draft events through the shared `AuditService` and `toDraftAuditEvent`. |
| `server/telegram/auditHook.test.ts` | Claude Code | Mocked-service tests: approve, reject, denied, non-owner, post failure. |
Follow-up (Dec 4, /pstack:interrogate on tg-audit-hcs, two adversaries, Sonnet): three verified findings fixed with tests. (1) `makeTelegramAuditOnEvent` now treats a missing or garbled `hcs.config.json` as `Audit not configured` and still starts the bot. (2) `demoIds` is keyed by the short callback id so a live and demo draft in the same millisecond keep their scopes; evicted drafts drop their demo flag. (3) `toDraftAuditEvent` runs inside the hook's try so a mapping failure cannot become an unhandled rejection. Author: Talos (direct edit after the TUI).

## M7 testnet execution (branch `m7-execute`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/m7-execute.md` | Talos (Grok Bot) | Claude Code prompt for M7 testnet execution (option B demo signer). |
| `package.json`, `pnpm-lock.yaml` | Claude Code | M7: add `viem` (pinned) for keccak256 and EIP-712 signing on the server. |
| `server/hl/exchange.ts` | Claude Code | M7: pinned-testnet HL order/cancel builder, allowlist guard, msgpack + connectionId, L1 signer call, `/exchange` POST, fixed error codes. |
| `server/hl/exchange.test.ts` | Claude Code | M7: production connectionId vector, mainnet/source/domain refusals, one test per forbidden action category, rounding, outcome mapping. |
| `server/hl/signer.ts` | Claude Code | M7: the demo signer (option B fallback): the box testnet API wallet, key read from `process.env` at call time only. One function, so option C can replace it. |
| `server/hl/signer.test.ts` | Claude Code | M7: signs with a key generated at test time; missing or malformed key gives a fixed code with no key text. |
| `src/lib/audit/audit.ts`, `src/lib/audit/audit.test.ts` | Claude Code | M7: `executed` event type (intent id, underlying, market, side, notional, HL order id, fill status, scope `testnet`), closed fields only; old events still parse. |
| `src/lib/audit/summary.ts`, `src/lib/audit/summary.test.ts`, `src/AuditLog.tsx` | Claude Code | M7: "Executed on testnet" badge and the shared summary for an executed order. |
| `server/hcs/service.ts`, `server/hcs/service.test.ts`, `server/hcs/vite-plugin.test.ts`, `server/telegram/auditHook.test.ts` | Claude Code | M7: `AuditService.recorded(eventId)` returns a draft event this process posted, so the executor can check an approval. Test doubles updated. |
| `server/execute/ledger.ts`, `server/execute/ledger.test.ts`, `.gitignore` | Claude Code | M7: persisted execution ledger (`.midbook/m7-daily.json`, gitignored): $500 per order on worst-case notional, $2,000 per UTC day, every executed intent id; corrupt file fails closed. |
| `server/execute/execute.ts`, `server/execute/execute.test.ts` | Claude Code | M7: execute one approved intent: recorded-approval match, denied refusal, server-side M6 re-run, caps, duplicate refusal, one marketable IOC, testnet sign and post, one `executed` audit event, fixed codes only. |
| `src/lib/execute.ts` | Claude Code | M7: browser request for `POST /api/execute`, shared result and refusal codes, the demo-signer label and human words for each outcome. |
| `server/execute/http.ts`, `server/execute/http.test.ts` | Claude Code | M7: `POST /api/execute` handler: the `/api/audit` POST guards (same origin, JSON, 4 KB, fixed codes), offline never executes. |
| `server/hcs/vite-plugin.ts` | Claude Code | M7: POST guards shared as `guardedJson`; mounts `/api/execute` on the same AuditService, ledger and demo signer (dev server only). |
| `src/lib/policy/policy.ts` | Claude Code | M7: `.ts` extensions on two imports, since the dev server config now loads the policy for the server-side M6 re-check. |
| `src/ExecutePanel.tsx` | Claude Code | M7: "Execute on testnet" with the demo-signer label, a Confirm/Cancel step, and the result or refusal in words. |
| `src/DraftCard.tsx`, `src/HedgeGroups.tsx` | Claude Code | M7: the card shows the execute step for approved, allowed intents; dev-server-only notional input for new intents (still M6-checked). |
| `src/lib/draft.ts`, `src/lib/draft.test.ts` | Claude Code | M7: optional fixed notional for a stated intent (dev only, for the live proof); M6 still decides. |
| `src/lib/audit/postEvent.ts` | Claude Code | M7: `addPostedItem` so the executed audit row shows at once. |
| `src/lib/execute.test.ts` | Claude Code | M7: request body, reply parsing, outcome words, exact demo-signer label. |
| `e2e/execute.spec.ts` | Claude Code | M7: mocked `/api/execute` and `/api/audit`: Execute, Cancel, Confirm, fill, executed audit row at 1440 and 390 px, a refusal, no Execute on denied or rejected intents, the dev notional input. |
| `server/execute/bundle.test.ts` | Claude Code | M7: builds the production bundle to a temp dir and greps it for `HL_TESTNET_`, `process.env`, signer code, the testnet exchange host and other secret env names. |
| `scripts/hl-testnet-close.ts`, `scripts/hl-testnet-close.test.ts`, `package.json` | Claude Code | M7 live-proof support: `pnpm hl:close --coin SOL` places one reduce-only IOC closing the whole testnet position in that coin, through the same builder, signer guard and $500 cap; prints only order id, status, filled size and average price. |
| `e2e/live/m7-live.spec.ts`, `playwright.live.config.ts`, `playwright.config.ts`, `package.json` | Claude Code | M7 live proof (operator-run, `pnpm test:live:m7`): state a $15 intent, approve, Execute, Confirm, wait for the result and the audit row, save `/workspace/midbook-m7-1440.png` and `-390.png`. Its own dev server on port 5174 with `.env` loaded; `e2e/live` is ignored by `pnpm test` and CI. |
| `README.md`, `package.json` | Claude Code | M7: what executes (testnet only), the demo-signer label, `/api/execute`, and the `dev:testnet`, `hl:close`, `test:live:m7` commands. |
| `docs/SPEC.md`, `docs/PLAN.md` | Claude Code | M7 status: built as the option B fallback for the demo signer, testnet only; option C pending a wallet signature; signing in the Vite dev middleware only until the production API server PR lands; the executed audit event. |
| `docs/KEYS.md`, `.env.example` | Claude Code | M7: `HL_TESTNET_AGENT_KEY` and `HL_TESTNET_MASTER_ADDRESS` (names only), read server-side at call time, never leave the server; the standing testnet key as the demo's honest gap. |
| `docs/DEMO_SCRIPT.md`, `CLAUDE.md` | Claude Code | M7: an optional Execute on testnet demo step; the new commands in the CLAUDE.md list. |
| `e2e/execute.spec.ts` | Claude Code | M7: poll the 390 px overflow check after a viewport resize (it raced the layout once). |
| `server/execute/execute.ts`, `server/execute/execute.test.ts` | Claude Code | M7 interrogate fix: refuse an intent with a recorded rejection, even if an approval is posted after it. |
| `server/hl/exchange.ts`, `server/hl/exchange.test.ts`, `scripts/hl-testnet-close.ts`, `scripts/hl-testnet-close.test.ts` | Claude Code | M7 interrogate fix: a sell's worst-case notional is bounded by the mid (an IOC sell can fill above its limit), in execute and the close script; the worst case is rounded to 6 decimals so float noise never refuses an exact fit. |
| `server/hl/exchange.ts`, `server/execute/execute.test.ts` | Claude Code | M7 interrogate fix: every Hyperliquid info and exchange call (reply body included) gives up after 10 s with its fixed code, so a hung host never hangs `/api/execute`; a posted order stays spent. |
| `docs/prompts/m7-merge-prod.md` | Talos (Grok Bot) | Claude Code prompt for merging main (production API server, M9, M10) into M7 and mounting `/api/execute` on the production server. |
| `docs/PLAN.md`, `README.md`, `CLAUDE.md`, `.env.example`, `server/prod-server.ts`, `server/prod.test.ts` (M11 merge) | Talos (Grok Bot) | Resolved the merge of main (M11) by keeping both sides; recorded the M7 live proof and the open approval finding in PLAN. |
| `package.json`, `pnpm-lock.yaml`, `.env.example`, `README.md`, `server/hcs/vite-plugin.ts`, `server/api/audit-route.ts`, `src/DraftCard.tsx`, `src/lib/policy/policy.ts`, `server/prod.test.ts`, `server/execute/execute.test.ts`, `e2e/execute.spec.ts` | Claude Code | M7 merge of main (production API server, M9, M10): conflict resolutions keeping both sides; the shared POST guards (`guardedJson`, `adaptNode`, `sendReply`) moved into `server/api/audit-route.ts`; tests updated for main's refusal to record an approval M6 denies and its hidden decision buttons on denied intents. |
| `server/api/execute-route.ts`, `server/api/execute-route.test.ts`, `server/hcs/vite-plugin.ts`, `server/hl/signer.ts`, `server/hl/signer.test.ts` | Claude Code | M7: the `/api/execute` handler moved from `server/execute/http.ts` to a shared route module (no more import cycle with the HCS Vite plugin); answers `not_configured` without `HL_TESTNET_AGENT_KEY`; the demo signer can read a given server env object at call time. |
| `server/prod-server.ts`, `server/prod.test.ts` | Claude Code | M7: `POST /api/execute` on the production server, sharing its AuditService with `/api/audit` and a ledger in `.midbook/m7-daily.json`; real-HTTP tests with mocked Hyperliquid and HCS, a key generated at test time, and `not_configured` without a key. |
| `docs/DEPLOY.md`, `README.md`, `docs/PLAN.md`, `docs/KEYS.md`, `docs/SPEC.md`, `CLAUDE.md`, `.env.example` | Claude Code | M7: `/api/execute` exists on the dev and production servers, testnet only, `not_configured` without a key; the production deploy leaves `HL_TESTNET_AGENT_KEY` unset unless Jian decides otherwise; execute guards and ledger file in the deploy plan. |

### Production API server (Claude Code)

See `docs/prompts/prod-server.md` for the full prompt.

| Path | Author | Notes |
| --- | --- | --- |
| `server/api/explain-route.ts`, `server/api/audit-route.ts` | Claude Code | Framework-neutral explain and audit request handlers, extracted from the Vite plugins and shared with the production server. |
| `server/api/audit-route.test.ts` | Claude Code | The audit handler tests, moved from `server/hcs/vite-plugin.test.ts` with import-path edits only. |
| `server/vite-plugin.ts`, `server/hcs/vite-plugin.ts` | Claude Code | Reduced to thin Vite mounts of the shared route modules. |
| `server/static.ts`, `server/prod-server.ts`, `server/prod.ts` | Claude Code | Production Node server: static `dist/` with SPA fallback, `/api/explain` and `/api/audit` through the shared route modules. `pnpm start` runs `server/prod.ts`. |
| `server/prod.test.ts` | Claude Code | Real-HTTP tests of the production server with fake fetch, env and HCS client (no network). |
| `e2e/prod-server.spec.ts` | Claude Code | Playwright smoke of `pnpm start` on its own port: landing, `/app?demo=1` via SPA fallback, offline `GET /api/audit`. |
| `README.md`, `CLAUDE.md`, `.env.example`, `docs/DEPLOY.md`, `docs/PLAN.md` | Claude Code | Production server run command, env names and deploy plan updates. |
| `server/explain-guard.ts`, `server/api/explain-route.ts`, `server/prod-server.ts`, `server/explain-guard.test.ts`, `server/prod.test.ts`, `README.md`, `CLAUDE.md`, `.env.example`, `docs/DEPLOY.md` | Claude Code | `MIDBOOK_TRUST_PROXY` (default off): `clientIp` ignores `X-Forwarded-For` unless the flag is `1`, then uses only the rightmost hop. Tests and docs updated. |

### MIDBOOK_TRUST_PROXY (Claude Code)

See `docs/prompts/trust-proxy.md` for the full prompt.

## MCP polish (branch `mcp-polish`)

| Path | Author | Notes |
| --- | --- | --- |
| `server/mcp/tools.ts`, `server/mcp/http.ts`, `server/mcp/rpc.ts`, `server/explain-guard.ts`, `server/mcp/mcp.test.ts`, `README.md`, `docs/DEPLOY.md` | Talos (Grok Bot) | Direct edits: group_summary drift rounded to 2 decimals; POST /api/mcp gets the /api/explain per-IP limiter (`rateLimit`, `clientIp`) with its own counter; tests for 429 and trust-proxy. |

## Final feedback fixes (branch `final-feedback-fixes`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/final-feedback.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Task prompt for the feedback-loop fixes. |
| `server/api/execute-route.ts`, `server/api/execute-route.test.ts`, `server/prod-server.ts`, `server/hcs/vite-plugin.ts`, `src/lib/executionPreview.ts`, `src/lib/executionPreview.test.ts`, `src/DraftCard.tsx`, `e2e/execute-preview.spec.ts`, `README.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Intent card previews the size at the live testnet mid via read-only `GET /api/execute-preview` (same sizing rule as execute), with a labelled demo-price fallback. |
| `docs/prompts/final-feedback-cifix.md`, `e2e/execute-preview.spec.ts` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Task prompt for fixing the hosted CI failure; the preview e2e no longer writes screenshots to a local-only absolute path (ENOENT on the runner). |
| `docs/prompts/final-feedback-guard.md`, `server/api/execute-route.ts`, `server/api/execute-route.test.ts`, `server/prod-server.ts`, `server/hcs/vite-plugin.ts`, `e2e/execute-preview-guard.spec.ts`, `README.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Task prompt; rebuilt on #33 (merge of m7-hardening); `GET /api/execute-preview` gets the origin allowlist (plus `Sec-Fetch-Site: same-origin`), its own per-IP rate limit and a 5 s market cache with in-flight dedupe. |
| `docs/prompts/final-feedback-reviewfix.md`, `server/hl/exchange.ts`, `server/api/execute-route.ts`, `server/api/execute-route.test.ts` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Task prompt for fixing the #46 interrogate findings; the preview caches `meta` and `allMids` once for every coin, so unknown or mis-cased markets cost no extra upstream reads; regression test. |
## M7 hardening (branch `m7-hardening`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/m7-hardening.md` | Talos (Grok Bot) | Claude Code prompt: approval token for /api/audit and guards on /api/execute. |
| `server/api/approval-tokens.ts` | Claude Code | M7 hardening: server-held single-use approval token store (issue, constant-time check, consume; TTL and size cap). |
| `server/api/audit-route.ts`, `server/api/execute-route.ts`, `server/explain-guard.ts`, `server/prod-server.ts`, `server/hcs/vite-plugin.ts` | Claude Code | M7 hardening: approval token on `approved`, origin allowlist and per-IP limit on `/api/execute` (reuses `checkOrigin`, `rateLimit`, `clientIp`). |
| `src/lib/audit/postEvent.ts`, `src/lib/execute.ts`, `src/HedgeGroups.tsx` | Claude Code | M7 hardening: in-memory token, header on approve, restate line, `rate_limited` wording. |
| `server/api/audit-route.test.ts`, `server/api/execute-route.test.ts`, `server/prod.test.ts`, `src/lib/audit/postEvent.test.ts`, `e2e/audit-events.spec.ts`, `e2e/fixtures/mock-audit.ts` | Claude Code | M7 hardening: token and execute-guard tests, updated mocks. |
| `README.md`, `docs/PLAN.md`, `docs/DEPLOY.md`, `.env.example` | Claude Code | M7 hardening docs, with the honest caveat that the token does not prove a human. |
| `server/api/approval-tokens.ts`, `server/api/audit-route.ts`, `server/api/audit-route.test.ts` | Claude Code | M7 interrogate fix: a rejection before the drafted post blocks token issue; regression test. |
| `src/lib/audit/postEvent.ts`, `src/HedgeGroups.tsx`, `e2e/audit-events.spec.ts` | Claude Code | M7 interrogate fix: Execute panel only when the server recorded the approval; e2e test. |
## Landing sections (branch `final-landing-sections`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/final-landing.md`, `src/Landing.tsx`, `e2e/landing.spec.ts`, `e2e/smoke.spec.ts` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | The task prompt, plus the what-it-is, loop, safety caps and audit trail landing sections and their e2e. |
| `docs/prompts/final-extra.md`, `docs/PLAN.md`, `docs/DEMO_SCRIPT.md`, `README.md` | Talos (Grok Bot) | Prompt for the extra small win run; Claude Code edits: stale status lines (merged PRs, Telegram audit wiring, built-but-limited MCP/x402, Uniswap, ENS) corrected in PLAN, DEMO_SCRIPT and README. |

## Final handover (branch `final-handover`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/final-handover.md`, `docs/HANDOVER.md`, `README.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Prompt for the handover run; the handover doc (state, done, left, run, env names, workflow notes, prompts per issue); README link to it. |
| `docs/prompts/final-handover-status.md`, `docs/HANDOVER.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Prompt for the handover status update run; HANDOVER now lists the open PRs #44 to #48 with CI state and next steps. |
## Final deploy prep (branch `final-deploy-prep`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/final-deploy.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Final deploy-prep prompt, verbatim. |
| `deploy/midbook-api.service`, `deploy/midbook-bot.service`, `deploy/midbook.nginx.conf`, `deploy/midbook.env.example`, `server/env-template.test.ts`, `docs/DEPLOY.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Deploy prep, nothing deployed: systemd units, nginx site, env template, a test that the template lists every env name `server/` reads, and numbered copy-paste steps in DEPLOY.md. |
| `docs/prompts/final-handover-update2.md`, `docs/HANDOVER.md` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Handover update 2 prompt, verbatim, and the HANDOVER update: merge order, #33 and #46 review status, resume points. |

## Landing copy and pitch slides (branch `landing-slides`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/landing-slides.md` | Claude Code (Opus) | The task prompt for this run, verbatim apart from local paths. |
| `src/Landing.tsx`, `e2e/landing.spec.ts` | Claude Code (Opus) | Security paragraph, security cards and footer rewritten to match M7 as built (testnet only, option B demo signer, option C not built, caps denied not queued); e2e updated. |
| `src/Slides.tsx`, `src/App.tsx`, `e2e/slides.spec.ts`, `src/Landing.tsx`, `e2e/landing.spec.ts`, `README.md` | Claude Code (Opus) | The `/slides` pitch deck (10 slides, keyboard and hash navigation), its route and e2e, a footer link from the landing page, and a README line. Removed in Track 1 (branch `track1-landing`): the landing is now the presentation. |
## Issue #40 follow-ups (branch `feedback-40`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/feedback-40.md` | Claude Code (Opus) | The task prompt for #40 items 2 to 8, verbatim apart from local commit identity details. |
| `src/HedgeGroups.tsx`, `src/lib/draft.ts`, `src/lib/draft.test.ts`, `server/execute/bundle.test.ts`, `e2e/execute.spec.ts`, `e2e/prod-server.spec.ts`, `e2e/live/m7-live.spec.ts`, `docs/DEMO_SCRIPT.md` | Claude Code (Opus) | #40 item 2: the fixed-notional field ships on every build as "Testnet order size (USD, optional)", still M6-checked; the bundle test asserts it is in the production bundle; Playwright checks the card text and the prod server. |
| `docs/DEMO_SCRIPT.md` | Claude Code (Opus) | #40 items 3, 4 and 6: presenter notes for step 4b (do not restart between Approve and Execute, option B not C, close is CLI only). |
| `docs/DEPLOY.md`, `deploy/midbook-bot.service` | Claude Code (Opus) | #40 item 7: run `pnpm install --frozen-lockfile` after every update before restarting; the bot unit installs before each start. |
| `server/execute/ledger.test.ts`, `server/execute/bundle.test.ts`, `docs/PLAN.md` | Claude Code (Opus) | #40 items 5 and 8: ledger write failure, leftover `.tmp` and day-rollover release tests; a fake key value in the build env never reaches the bundle; accepted-limit notes in PLAN M7. |
## Approval token follow-up (branch `sec-41`, issue #41)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/sec-41.md` | Claude Code (Opus), prompted by Jian's orchestrating agent | The task prompt for interrogate findings 3 and 4, recorded. |
| `src/lib/draft.ts`, `src/lib/draft.test.ts`, `src/lib/audit/draftEvents.test.ts`, `server/telegram/bot.ts` | Claude Code (Opus) | Finding 3: intent ids end in 53 random bits instead of the clock; regression test. |
| `server/api/approval-tokens.ts`, `server/api/audit-route.ts`, `server/api/audit-route.test.ts` | Claude Code (Opus) | Finding 4: a repeated drafted post that presents the intent's current token (live or expired) gets a fresh one; regression test. |
| `src/lib/audit/postEvent.ts`, `src/lib/audit/postEvent.test.ts` | Claude Code (Opus) | Finding 4: the console renews a refused token once and retries the approval; test. |
| `README.md`, `docs/DEPLOY.md`, `docs/PLAN.md`, `docs/SPEC.md` | Claude Code (Opus) | Docs for random intent ids and token renewal; PLAN M7 open-finding line replaced; the remaining accepted limit stated. |
| `server/static.test.ts` | Claude Code (Sonnet), orchestrated by Claude Code (Opus) for Jian | Regression test: the static handler must not leave an unhandled realpath rejection when dist is gone. |
| `docs/OPTION_C.md`, `docs/prompts/option-c-note.md` | Claude Code (Sonnet), orchestrated by Claude Code (Opus) for Jian | Option C design note (testnet, per-intent one-time key), the ranked list of other pending features from #39, and the prompt, summarised. |

## Console polish (branch `console-polish`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/console-polish.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt for the console polish pass, summarised. |
| `src/Console.tsx`, `e2e/smoke.spec.ts`, `e2e/snapshot.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The placeholder "Sidebar" becomes a sticky sidebar with the Midbook logo (link home) and a two-item nav (Portfolio, Overview); tests look for the logo link instead of the placeholder text. |
| `src/HedgeGroups.tsx`, `e2e/execute.spec.ts`, `server/execute/bundle.test.ts`, `docs/DEMO_SCRIPT.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Order size field on one row ("Testnet order size (USD)", placeholder "full drift", muted helper text); "Near liquidation" badge under the value so the Liq. distance column aligns; the sticky Underlying cell follows the row hover tint and gets a hairline edge when the table scrolls sideways. |
## Production quote and ENS routes (branch `prod-routes`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/prod-routes.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt, recorded. |
| `server/api/eth-read-route.ts`, `server/api/eth-read-route.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | One route module for GET `/api/quote` and `/api/ens`, shared by the dev plugins and `pnpm start`: explain origin allowlist (same-origin GETs pass), per-IP limit per route, fixed error codes, short success-only cache; unit tests with mocked fetch. |
| `e2e/prod-eth-read.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Both routes on the production server through their real guards, Ethereum RPC mocked. |
| `docs/prompts/tg-explain.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt for Telegram Explain, recorded. |
| `server/telegram/explain.ts`, `server/telegram/explain.test.ts`, `server/telegram/bot.ts`, `server/telegram/run.ts`, `server/telegram/status.ts`, `server/telegram/guards.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Telegram `/explain <address> [UNDERLYING]`: the console's three-part explanation through the same `handleExplain` path (LLM with its reply guard only when a key is set, else rule-based); tests with mocked Telegram, portfolio loader and OpenRouter. |
| `docs/PLAN.md`, `README.md`, `docs/DEMO_SCRIPT.md`, `docs/OPTION_C.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Telegram `/explain` documented; M5 status and the #39 ranked list updated (Explain done, state-intent from a command still pending). |

## Submission audit (branch `submission-audit`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/PLAN.md`, `docs/SPEC.md`, `docs/KEYS.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Issue #36: stale status lines corrected against merged PRs and code (M5 live Telegram run, M7 live proof, HCS topic live, prod routes, M12 keys note and `/slides`; SPEC x402 and HCS wording; KEYS standing-key wording). |
| `.env.example`, `deploy/midbook.env.example`, `server/env-template.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | `MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT` and `MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS` added; the template test now also checks rate-limit names built from a `prefix: "MIDBOOK_…"` literal (red before the names were added). |
| `docs/SUBMISSION_AUDIT.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Issue #43 audit: PASS/FAIL/TODO checklist, form steps, draft honesty block, findings for the README/HANDOVER/DEMO_SCRIPT owner. |
| `docs/prompts/submission-audit.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt for the submission audit, summarised. |

## Backfilled rows

Tracked files that had no row by path in this file, found by the submission audit (`git ls-files` against this file, backfilled on Dec 5). Every commit is by 0xJian21. The M5 Telegram follow-up notes above say Claude Code wrote the three test files ("and tests"); who wrote the two prompts is not recorded.

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/tg-dedupe.md` | Prompt writer not recorded; author per commit history (0xJian21) | Prompt given to Claude Code for the Telegram dedupe fix (c13c673 "Record Telegram dedupe prompt"). Backfilled on Dec 5. |
| `docs/prompts/tg-audit-interrogate.md` | Prompt writer not recorded; author per commit history (0xJian21) | `/pstack:interrogate` prompt given to Claude Code for the Telegram audit hook (2ddac82 "Record Telegram audit interrogate prompt"). Backfilled on Dec 5. |
| `server/telegram/offset.test.ts` | Claude Code, author per commit history | Persisted getUpdates offset tests (196f3d7 "Persist the Telegram getUpdates offset atomically"); covered above only as "and tests". Backfilled on Dec 5. |
| `server/telegram/lock.test.ts` | Claude Code, author per commit history | Poller lock tests (2f4ca1a "Add a single-instance lock file for the Telegram poller", 0368bc9 "Hold the Telegram poller lock in the Node process"). Backfilled on Dec 5. |
| `server/telegram/pollLoop.test.ts` | Claude Code, author per commit history | Poll loop tests (23eb5eb, 311cc26, 7100ade "Dedupe Telegram updates by update_id"). Backfilled on Dec 5. |

## Final docs (branch `final-docs`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/final-docs.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt for the final demo script, README and handover pass, summarised. |
| `docs/DEMO_SCRIPT.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Issue #34: final timed recording script (about 2:30), pre-recording checklist, optional live testnet step 4b, "say this, not that" list; UI strings checked on `/app?demo=1` and `/slides`. |
| `README.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Judge-ready top: pitch, Try it, real vs demo vs testnet, sponsor integrations with file paths, security summary, checks; the reference sections kept, the duplicate Telegram section and the stale "not deployed" line removed. |
| `docs/HANDOVER.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Status rewritten for Dec 5 (main `bea4367`, PRs merged, public demo hosting, what is left, decisions); env names from #46 and #56 and `PW_PORT` added; prompts for closed issues removed; submission audit (#58) findings folded in and linked. |
| `design/` (brand kit: mascot, logo, icon, tokens, sheets; `design/references/`; `design/README.md`) | human (supplied by Jian) | v2 brand kit and visual references, re-exported into the repo on Dec 5; references are screenshots used only for visual checks. |
| `docs/HANDOVER_V2.md` | human (supplied by Jian) | v2 handover: positioning and Tracks 1 to 6. |
| `public/favicon.svg` (v2) | human (supplied by Jian) | Replaced the Vite default with the brand-kit idle mascot (`design/brand-kit/mascot/midbook-mascot-idle.svg`). |

## Landing v2 (branch `track1-landing`)

| Path | Author | Notes |
| --- | --- | --- |
| `src/App.tsx`, `src/Console.tsx`, `src/Landing.tsx`, `e2e/landing.spec.ts` (Slides removal) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | HANDOVER_V2 Track 1: `/slides` route, `src/Slides.tsx` and `e2e/slides.spec.ts` deleted; the console sidebar and landing footer links to it removed. |
| `src/App.tsx` (lazy console) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 1: the `/app` console loads as its own chunk (`React.lazy`), so `/` ships about 311 kB of JS instead of 865 kB. |
| `index.html`, `public/apple-touch-icon.png`, `src/assets/midbook-mascot-idle.svg` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 1: title and meta description for the new positioning, theme-color, an apple-touch-icon resized from the brand-kit app icon, and a copy of the brand-kit idle mascot (human-made asset) for the landing hero. |
| `src/Landing.tsx`, `src/landing/Orbit.tsx`, `src/landing/Mocks.tsx`, `src/landing/landing.css` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 1 landing v2: orbit hero (idle mascot at the centre, monogram venue chips on slow rings), five sections with one line each and a JSX mock (connectors, chat with collapsible checks, intent to single-use approval to testnet fill and Hedera audit, Polymarket and news suggestion marked preview, perp plus prediction-market payoff chart), a trust strip and footer. Navy grain, scroll reveals with IntersectionObserver and CSS, reduced-motion support, and presenter keys (PageDown, Space, arrows, Home, End) with section hash anchors. Figures are labelled examples. |
| `e2e/landing.spec.ts`, `e2e/smoke.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 1: Playwright for the hero, every section, honest-claim checks, presenter keys and hash anchors, 1440x900 and 390x844 (no overflow, no console errors) and reduced motion; smoke test follows the new headline and CTA. |
| `docs/prompts/track1-landing.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Task summary of the Track 1 (landing v2) prompt. |
## Track 2 chat console (branch `track2-chat`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/track2-chat-console.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt for HANDOVER_V2 Track 2 (chat-first console shell, chat flow, history, portfolio move), summarised. |
| `src/lib/chatStore.ts`, `src/lib/chatStore.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Chat sessions in localStorage (create, title from the first message, rename, delete, cap, validated reads, interrupted runs settled on load); never stores approval tokens. |
| `src/lib/chatRoute.ts`, `src/lib/chatRoute.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Rule-based chat message routing: key requests refused first (M6 screen), address detection, demo, follow-ups (explain, fix, recheck), honest help reply. |
| `src/lib/chatAgent.ts`, `src/lib/chatAgent.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The chat's checks as pure data from a real portfolio: the five tool-card results (positions, hedge groups, funding, liquidation distance, M6 policy), the headline (hedged %, USD exposed), the focus group and the M6-checked fix. |
| `src/lib/explainClient.ts`, `src/HedgeGroups.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The `/api/explain` fetch moved out of HedgeGroups so the portfolio table and the chat share it. No behaviour change. |
| `src/assets/mascot/*.svg`, `src/Mascot.tsx`, `src/index.css` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Brand-kit mascot SVGs copied unchanged (idle, thinking, happy, alert) with a small component; Inter weights, brand panel/raised/subtle and status-background colours and a reduced-motion-safe bob animation added to the theme. |
| `src/Plugins.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Placeholder `PluginsPage` (a heading only); the `track2-plugins` branch replaces the file wholesale. |
| `src/lib/chatRoute.ts`, `src/lib/chatRoute.test.ts` (trust reply) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | A fixed reply on approvals: read-only, can never withdraw, M6 caps, one-time single-use key per action, Hedera audit. |
| `src/DraftCard.tsx`, `src/ExecutePanel.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | DraftCard: an `actions` slot beside Approve/Reject (the chat's Adjust), brand status colours, pill buttons. ExecutePanel: optional `done`/`onDone` so the chat keeps the result in the session. Test ids and text unchanged. |
| `src/lib/chatRun.ts`, `src/lib/chatStore.ts` (text action) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | One chat turn: route the message, read Hyperliquid (or demo data), the checks, `/api/explain` with the browser fallback, state the fix and post its drafted event only on a user action, approve/reject via `postDraftEvent`. |
| `src/ResultPanel.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Right-hand panel shown only when there is an intent: status, hedged gauge with the ±2% target band, before→after rows (hedged, drift), order, M6 rule line, status and testnet label. |
| `src/Chat.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Chat home (mascot, heading, composer, suggestion chips, lock line) and thread: user bubbles, mascot header per reply, collapsible tool cards, headline, explain paragraph, intent card with Approve/Adjust, execute result and HashScan link; `?demo=1`/`?address=` start a chat that states no fix until asked. |
| `src/Strategies.tsx`, `src/Settings.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Strategies: the active basis hedge with its thresholds and caps, the planned perp + prediction-market hedge marked not built. Settings and account: watchlist, agent ENS, demo links, honest server notes (Hedera audit read live), clear chat history. |
| `src/App.tsx`, `src/ConsoleLayout.tsx`, `src/Console.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Nested `/app` routes (chat, `c/:id`, portfolio, plugins, strategies, settings) under a sidebar with New chat, history (rename, delete), nav and Settings; a drawer below md. The portfolio console moves to `/app/portfolio` unchanged except its sidebar (Overview and Slides links removed; `/slides` stays). |
| `e2e/*.spec.ts` (route updates: audit, audit-events, data-source, draft, dust, ens, execute, execute-preview, execute-preview-guard, explain, fills-paging, hedge, layout, loading, portfolio, prod-eth-read, prod-server, quote, small-balances, smoke, snapshot, watchlist) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The portfolio specs now open `/app/portfolio`; smoke checks the chat composer at `/app`; the 390px snapshot check looks for the hidden sidebar instead of the home link (the mobile header now has one). Coverage unchanged. |
| `src/Chat.tsx` (one result panel) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The result panel renders once: beside the chat from 1024px, inline above the intent below it (matchMedia), so it is never in the DOM twice. |
| `e2e/chat.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 2 done-when: fresh chat, HL address (info API mocked), tool cards expand, explain, intent at the mocked live testnet price, approve with the token, execute mocked to a testnet fill, audit link, history after reload, rename, delete; plus honest replies, key refusal, follow-ups, Adjust, `?demo=1`, `?address=`, read failure, 390px drawer and sidebar links. |
| `src/ResultPanel.tsx`, `src/Chat.tsx`, `e2e/chat.spec.ts` (polish) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Gauge markers kept inside the track; the panel's order row shows the side and notional (the card shows the live size); a solid composer backdrop. |
| `src/lib/chatStore.ts`, `src/lib/chatStore.test.ts` (demo title) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | A demo chat is titled "Demo portfolio" in the history. |
## Track 2 Plugins (branch `track2-plugins`)

| Path | Author | Notes |
| --- | --- | --- |
| `server/api/connectors-route.ts`, `server/api/connectors-route.test.ts`, `server/connectors/vite-plugin.ts`, `server/prod-server.ts`, `server/prod.test.ts`, `vite.config.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | `GET /api/connectors`: connector list with status from env presence only (never values) plus static capabilities, mounted in the dev server and `pnpm start`; unit tests with fake env objects and a prod-server test. |
| `src/lib/connectors.ts`, `src/lib/connectors.test.ts`, `src/lib/hyperliquid.ts` (`fetchMid`) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Plugins page client: the `/api/connectors` shape (shared with the route), its validation, and each connector's real "Test" call through existing helpers and endpoints, with fake-fetch tests. |
| `src/Plugins.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | `PluginsPage` (page content only, no app shell): connector cards with the real status from `/api/connectors` (icon + word, brand status colours), capability chips, an inline live "Test" per connector, a "Coming next" row and the "Add connector" dialog (read-only first, one-time key per action). |
| `e2e/plugins.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Plugins page e2e at the temporary `/app/plugins` route, all endpoints mocked: statuses, Test success and error, load error, Add connector dialog, 390px overflow. |
| `src/App.tsx` (temporary `/app/plugins` route) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Test-only route rendering `PluginsPage` in a dark wrapper; committed alone (10215f9) so the merge can drop it. Row added here, one commit late. |
| `CLAUDE.md` (`pnpm start` route list), `docs/prompts/track2-plugins.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | `GET /api/connectors` added to the production route list; the Track 2 Plugins task prompt, summarised. |
| `docs/screenshots/v2/track2/*.png` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 2 PR screenshots at 1440 and 390 (chat home, tool cards, intent and result panel, executed with mocked testnet fill, drawer, Plugins, Strategies, Settings, Portfolio). |
| `src/ConsoleRoutes.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The /app nested routes (Track 2) in their own lazily loaded module, so the Track 1 landing keeps its small bundle. |
| `docs/screenshots/v2/track1/*.png` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 1 PR screenshots of the landing hero and sections at 1440 and 390. |
| `src/lib/signals/types.ts`, `src/lib/signals/types.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Signals (Tracks 3 to 5): shared reply shapes for the Polymarket and news routes, the news source list, and ticker/name keyword matching for ETH, BTC, SOL and HYPE. |
| `server/polymarket/gamma.ts`, `server/polymarket/gamma.test.ts`, `server/polymarket/vite-plugin.ts`, `server/api/polymarket-route.ts`, `server/api/polymarket-route.test.ts`, `server/read-capped.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: read-only GET /api/polymarket/trending over the keyless Gamma API (crypto tag, by 24h volume), defensive parsing of the JSON-string outcomes, 60 s cache, origin and per-IP guards, offline fixed error. No execution of any kind. |
| `server/polymarket/fixtures/gamma-markets.json` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Trimmed capture of the real Gamma /markets reply (Dec 5 2026), known fields only, for tests. |
| `server/prod-server.ts`, `server/prod.test.ts`, `vite.config.ts`, `.env.example`, `deploy/midbook.env.example` (Polymarket) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Mounted /api/polymarket/trending in both servers; MIDBOOK_POLYMARKET_RATE_LIMIT / _WINDOW_MS names added. |
| `src/lib/signals/suggest.ts`, `src/lib/signals/suggest.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: pure suggestions from net Hyperliquid exposure plus trending Polymarket markets: threshold and direction parsed from the question, the outcome that pays against the exposure, stake 5% of exposure capped at $100, and a `{ venue: "polymarket", mode: "preview", executable: false }` intent with a plain-words why. |
| `src/lib/signals/payoff.ts`, `src/lib/signals/payoff.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5: pure combined payoff of a perp leg plus a binary prediction leg at expiry: chart points (with the step at the threshold), max loss/gain in range, breakevens, payoff on each side of the threshold and drift; tests use hand-computed numbers. |
| `server/news/parse.ts`, `server/news/parse.test.ts`, `server/news/news.ts`, `server/news/news.test.ts`, `server/news/vite-plugin.ts`, `server/api/news-route.ts`, `server/api/news-route.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 3: GET /api/news/feed (fixed allowlist of four free crypto RSS feeds, no new dependency: a small RSS/Atom parser) and GET /api/news/article (https only on the outlets' own hosts, redirects followed by hand only within the outlet, 1 MB and 8 s caps); all fetched text stripped to plain text and capped; caches, origin and per-IP guards, offline fixed error. |
| `server/news/fixtures/*.xml` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Trimmed captures (first five items) of the real CoinDesk, The Block, Decrypt and Cointelegraph feeds (Dec 5 2026), for tests. |
| `server/prod-server.ts`, `server/prod.test.ts`, `vite.config.ts`, `.env.example`, `deploy/midbook.env.example` (news) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Mounted the news routes in both servers; MIDBOOK_NEWS_RATE_LIMIT / _WINDOW_MS names added. |
| `src/lib/signals/cite.ts`, `src/lib/signals/cite.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 3: pure citations: sources that mention an underlying (title first, at most three), a "Sources: …" line and a "citing …" why fragment, titles clipped at a word with the UTC day. |
| `src/lib/explain.ts`, `src/lib/explain.test.ts`, `server/explain.ts`, `server/explain.test.ts` (sources) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 3: optional `sources` on the explain input (at most five; title, https url, outlet, short excerpt, date; rebuilt with length caps, anything off is a 400). The prompt carries them in their own escaped <<<SOURCES block marked untrusted data; the template and an accepted model reply both get a "Sources: …" line built from the titles. Backward compatible. |
| `docs/prompts/signals-server.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The task prompt for the signals server layer (Tracks 3 to 5), summarised. |
| `CLAUDE.md`, `docs/HANDOVER.md` (signals) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | `pnpm start` route list brought up to date (execute-preview, quote, ENS, Polymarket, news); signals rule and env names (names only). |

## Track 4 Polymarket (branch `track4-polymarket`)

| Path | Author | Notes |
| --- | --- | --- |
| `src/lib/signals/polymarket.ts`, `src/lib/signals/polymarket.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: browser client for GET /api/polymarket/trending: AbortSignal, strict parse (whole reply refused on any malformed market; links only to polymarket.com/event pages), server error codes in plain words. |
| `src/lib/signals/trends.ts`, `src/lib/signals/trends.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: pure "Checked Polymarket trends" step (underlyings to ask about, one-line result, detail lines) and the pick of suggestions shown (at most three legs, two per underlying, three related). |
| `src/lib/chatTrends.ts`, `src/SuggestionCards.tsx`, `src/Chat.tsx`, `src/lib/chatRun.ts`, `src/lib/chatRoute.ts`, `src/lib/chatRoute.test.ts`, `src/lib/chatStore.ts`, `src/lib/chatStore.test.ts` (Polymarket) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: the Polymarket step after each check and on "polymarket" / "trends" (demo portfolio, labelled, when nothing is read yet); a persisted trends message; the tool card, suggestion cards with a "Preview · not executable" intent block and no approve or execute control, a "Why preview only?" disclosure and a related-markets list; a home chip. |
| `server/api/connectors-route.ts`, `server/api/connectors-route.test.ts`, `src/lib/connectors.ts`, `src/lib/connectors.test.ts`, `src/Plugins.tsx`, `e2e/plugins.spec.ts` (Polymarket) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: Polymarket connector flipped to read-only with a "Preview only — no execution" capability and note; its Test names the top market by 24h volume. |
| `e2e/polymarket.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 4: Playwright with /api/polymarket/trending and the HL info API mocked: address to trends card to preview-only suggestion (no execute control, kept after reload), demo fallback from the home chip, error path, Plugins Test pass and fail, 390px. |
| `docs/prompts/track4-polymarket.md`, `docs/screenshots/v2/track4/*.png` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The Track 4 task prompt, summarised; screenshots at 1440 and 390 of the chat suggestions (demo portfolio against the live Gamma API) and the Plugins Polymarket card. |
## Track 3 News (branch `track3-news`)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/prompts/track3-news.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The Track 3 task prompt (attach news sources in chat), summarised. |
| `src/lib/signals/news.ts`, `src/lib/signals/news.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Browser client for /api/news/feed and /api/news/article: strict parsing (items off the outlet allowlist dropped), fixed error codes in plain words, client-side link check against the four outlets, and a pasted link that falls back to the feed item when the outlet will not serve the article (CoinDesk 429). Fake-fetch tests. |
| `src/lib/signals/attach.ts`, `src/lib/signals/attach.test.ts`, `src/lib/chatStore.ts` (sources) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | News sources pinned to a chat session: attach (once per article, at most five), remove, the stored-shape check (explain-route caps, https on the four outlets only, re-checked on every localStorage read) and the intent's "why" with the citation. Tests include reload persistence and tampered storage. |
| `src/lib/chatRun.ts` (sources) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Explain sends the attached sources that mention the focus underlying in the existing `sources` field and records them on the explain message; deciding an intent freezes the sources its why cited. |
| `src/AttachSource.tsx`, `src/SourceChips.tsx`, `src/Chat.tsx`, `src/DraftCard.tsx` (attach and cite) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The composer's paperclip opens an "Attach a news source" dialog (From a feed: pick an outlet, latest stories, click to attach; Paste a URL: checked against the four outlets before any request). Removable source chips above the input, a "Sources" row of links under each explanation, and a "Why" line on the intent card with the citation. All third-party text plain, links `rel="noopener noreferrer"`. |
| `server/api/connectors-route.ts`, `server/api/connectors-route.test.ts`, `src/lib/connectors.ts`, `src/lib/connectors.test.ts`, `e2e/plugins.spec.ts` (News live) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The News connector goes from "coming soon" to read-only with a live "Read RSS" capability; its Test fetches the CoinDesk feed through /api/news/feed and shows the latest headline, or the failure in plain words. |
| `e2e/news.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 3 e2e with /api/news/*, the Hyperliquid info API and /api/explain mocked: attach from a feed, chip, explain request and Sources row, intent why, reload, remove; pasted link refused before any request, the CoinDesk feed fallback and an honest error; outlet switch and failed feed; 390px overflow; the Plugins News Test. |
| `docs/screenshots/v2/track3/*.png` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 3 screenshots at 1440x900 and 390x844 from a live dev server (real Cointelegraph feed items, Dec 5 2026; demo portfolio): the attach dialog's feed tab, the chat with a source chip and the cited explanation, and the intent card's why with the citation. |
## Track 5 Perp + prediction hedge (branch `track5-hedge`)

| Path | Author | Notes |
| --- | --- | --- |
| `src/lib/predictionHedge.ts`, `src/lib/predictionHedge.test.ts`, `src/lib/draft.ts` (export `intentId`) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5: pure template logic: hedge-able Polymarket markets for an underlying, the outcome that pays against the perp, default stake (suggestions' rule) and cover stake clamped under the M6 $500 cap, form → payoff inputs, the HL short leg as a normal M6-checked Draft (a long leg is chart-only: the testnet route only opens shorts), the Polymarket leg as a never-executable preview intent, and a plain-words reading; hand-computed unit tests. |
| `src/PayoffChart.tsx`, `src/lib/predictionHedge.ts` (`niceTicks`, market ranking by the losing side), `src/lib/predictionHedge.test.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5: Recharts payoff chart (perp and prediction legs in neutral greys, combined in accent, vertical step at the threshold, faint risk wash under $0, round axis ticks, mono labels, dark tooltip) per the brand data-viz sheet. |
| `src/PredictionHedge.tsx`, `src/Strategies.tsx` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5: the template on /app/strategies (replaces the "Not built yet" card; `?template=prediction&session=<id>`): legs pre-filled from the chat session, live HL mark (public info API) or the open position, Polymarket markets from /api/polymarket/trending (minimal private client), outcome and stake (clamped under $500, "cover the perp loss"), chart, stats and plain words. The HL short leg is a normal intent (M6 verdict, drafted post with the single-use approval token, Approve, the existing ExecutePanel, testnet only); the Polymarket leg is badged "Preview · not executable" with a market link and no approve or execute. |
| `src/lib/chatRoute.ts`, `src/lib/chatRoute.test.ts`, `src/lib/chatRun.ts`, `src/lib/chatStore.ts`, `src/Chat.tsx` (prediction entry) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5: "hedge with a prediction market" / "perp + polymarket" routes to a short reply with a link that opens the template for this chat session. |
| `e2e/prediction-hedge.spec.ts` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5 e2e, every endpoint mocked (trending, HL info, explain, execute-preview, audit, execute): chat entry opens the template for the demo session, chart svg and stats, Polymarket leg badged preview with a link and no buttons, stake clamp, perp leg stated, approved with the token and executed to a mocked testnet fill; long leg chart-only, over-cap denial, market list failure; 390 no overflow. |
| `src/PayoffChart.tsx`, `src/PredictionHedge.tsx` (polish) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Compact $K axis ticks, the threshold label on the roomier side of its line, and one breakeven shown where a cent-rounded cover stake leaves two a few cents apart. |
| `src/Chat.tsx` (scroll margin) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The scroll-to-latest target gets a bottom scroll margin so a reply's button is not hidden behind the sticky composer. |
| `docs/screenshots/v2/track5/*.png` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 5 screenshots at 1440x900 and 390x844 from the live dev server (real Gamma markets and HL mark, demo portfolio session, ETH short $300 with YES on "reach $2,400" sized to cover): chat entry, template, payoff chart and stats, legs after approval and a mocked testnet fill (only /api/audit and /api/execute mocked; no order, no Hedera post). |
| `docs/prompts/track5-hedge.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The Track 5 task prompt, summarised. |
## Track 6 Submission (branch `track6-submission`)

| Path | Author | Notes |
| --- | --- | --- |
| `README.md` (v2) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: judge-ready README for the v2 positioning (an agent for your whole on-chain portfolio, venues as connectors, a single-use approval per action; option B demo signer today, option C not built), Try it for the landing, chat, demo, Plugins and Strategies, a real / demo / testnet / preview table, sponsor integrations with code and test paths, security summary, fresh-clone counts, the Signals and connectors routes; every `/slides` mention removed. |
| `docs/DEMO_SCRIPT.md` (v2) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: the timed recording script, presented from the landing (PageDown and section hashes) and then the live console: demo chat from the home chip, tool cards, explain, attach a news source and cite it, the intent at the live testnet price, approve, optional live testnet execute with the audit HashScan link (Jian's OK only), Polymarket suggestions as preview, the perp + prediction hedge template, Plugins Test. Pre-recording checklist, UI strings checked against the code, and a "say this, not that" list. |
| `docs/SUBMISSION_AUDIT.md` (v2) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: the #58 audit re-run for v2 at `5f463a9`: attribution coverage (0 missing of 487), key-shape scan of tracked files and history (one public test vector), claim scan, README links, sponsor and connector claims checked against code and tests, fresh-clone CI counts, production smoke including the Polymarket, news and connectors routes, the form checklist and an updated honesty block. |
| `docs/DEPLOY.md` (smoke checks) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: step 9 smoke checks for `GET /api/connectors`, `/api/polymarket/trending` and `/api/news/feed` (same-origin 200 or 502 upstream, evil origin 403). |
| `docs/HANDOVER.md` (v2) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: status for v2 (PRs #60 to #64 open, the `track6-submission` integration branch, fresh-clone counts), the merge order (#60 first then #61 to #64 retargeted to `main`, or this branch alone), what is live, hosting notes for the quick tunnel and the v2 preview, the API route names, decisions left for Jian, a v2 table, and prompts without `src/Slides.tsx`. |
| `docs/SPEC.md` (v2 scope) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: "Out of scope" now says execution stays Hyperliquid testnet only while read-only and preview connectors (Uniswap quote, ENS, Polymarket preview, news RSS) sit beside it, and names the perp + prediction hedge template; Surfaces mentions the chat console and the landing as the presentation. |
| `docs/PLAN.md` (v2 status) | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | Track 6: M12 notes the `/slides` deck removed in v2 (the landing is the presentation), and the decision log records the v2 positioning and the open track PRs. |
| `docs/prompts/track6-submission.md` | Claude Code (Opus), orchestrated by Claude Code (Opus) for Jian | The Track 6 task prompt (cleanup and submission), recorded. |

## v3 (branch per track, from `main` after #65)

| Path | Author | Notes |
| --- | --- | --- |
| `docs/HANDOVER_V3.md` | Claude (claude.ai), for Jian | The v3 handover from Jian's feedback on v2: decisions (single-use approval wording, wallet login with browser-only storage, "Hedge in prediction market", Permissions in Settings) and Tracks A to E with priority and prompts. Added unchanged. |
| `design/references/desk-swart/footer.png` | Jian (screenshot) | Footer reference for Track A9, a screenshot of desk-swart.vercel.app. Inspiration only, not copied. |
| `src/lib/permissions.ts`, `src/lib/permissions.test.ts` | Claude Code (Opus) for Jian | Track B6: the user's hedge rules (caps, allowed coins, drift threshold, approval mode) in localStorage, clamped so they only tighten the server's M6 config; `policyFor` narrows the config the browser drafts against. |
| `src/lib/chatAgent.ts`, `src/lib/chatRun.ts`, `src/lib/hedge.ts` (permissions) | Claude Code (Opus) for Jian | Track B6: the chat check and fix use the stored drift threshold, caps and coins; `isDriftAlert` takes an optional threshold. |
| `src/PermissionsCard.tsx`, `src/Settings.tsx` (Permissions) | Claude Code (Opus) for Jian | Track B6: Settings → Permissions, an editable form for caps, allowed coins, drift threshold and approval mode ("Auto within caps" shown as not built); approval note reworded to "single-use approval". |
| `src/lib/walletSession.ts`, `src/lib/walletSession.test.ts`, `src/lib/wallet.ts`, `src/lib/chatStore.ts` (per-wallet key) | Claude Code (Opus) for Jian | Track B login: an injected wallet signs a nonce message, the browser verifies it with viem, and chats are stored under a per-address key (demo mode keeps the original key). No server account, no key handled. |
| `src/WalletButton.tsx`, `src/ConsoleLayout.tsx` (collapse, wallet), `src/Logo.tsx` (mark only) | Claude Code (Opus) for Jian | Track B1: the sidebar collapses to icons (remembered), links Hedge in prediction market, and ends with the wallet sign-in row. |
| `src/BrandMark.tsx` | Claude Code (Opus) for Jian | Brand marks: ENS, Hedera, Telegram, OpenRouter and MCP paths from simple-icons v16.39.0 (CC0-1.0); brand-colour lettermarks for Hyperliquid, Uniswap, Polymarket and x402, which simple-icons lacks. |
| `src/ConsoleModal.tsx`, `src/lib/connectorSetup.ts`, `src/Plugins.tsx` (modal) | Claude Code (Opus) for Jian | Track B4: Plugins as a Claude-settings-style modal over the chat: list with status on the left, details on the right with the brand mark, capabilities, "How to connect" steps and a sample config (env names only), Test, and Add connector. |
| `src/Strategies.tsx` (modal, PredictionPage), `src/ConsoleRoutes.tsx`, `src/Chat.tsx` and `src/lib/chatRun.ts` (link) | Claude Code (Opus) for Jian | Track B5: Strategies as a modal with a step diagram, the approval point highlighted, inputs from the user's Permissions and "Use in chat"; the prediction template moves to its own page at /app/prediction (the old ?template link redirects). |
| `src/lib/signals/drop.ts`, `src/lib/signals/drop.test.ts`, `src/useSignals.ts`, `src/SignalsPanel.tsx`, `src/ConsoleLayout.tsx` (panel, drop) | Claude Code (Opus) for Jian | Track B2: a right panel with News and Polymarket tabs (read-only feeds). Items drag into the chat or are added with +: a story attaches as a cited source, a market asks the chat for the prediction-market hedge. The dragged payload is parsed as untrusted input. |
| `src/Chat.tsx`, `src/SuggestionCards.tsx`, `src/lib/chatRoute.ts`, `src/lib/chatRun.ts`, `server/api/connectors-route.ts` (wording) | Claude Code (Opus) for Jian | v3 decision: "one-time key" becomes "single-use approval" wherever the per-move wallet key is not built; the option C note keeps saying it is not built. |
| `src/Mascot.tsx` (InteractiveMascot), `src/index.css` (hop), `src/Chat.tsx` (mascot) | Claude Code (Opus) for Jian | Track B3: the mascot above the chat leans toward the cursor, hops and turns happy when clicked, and rests in the agent's state (thinking, alert, happy after a fill); still with reduced motion. |
| `src/PermissionsCard.tsx` (noValidate) | Claude Code (Opus) for Jian | The form clamps out-of-range values on save instead of the browser blocking the submit. |
| `e2e/shell.spec.ts` | Claude Code (Opus) for Jian | Track B tests (all APIs mocked, no key or real signature): sidebar collapse persists, wallet refusals and per-wallet chats, signals + and drag into the chat, Permissions tighten the chat's policy check, mascot click, 390px fit. |
| `e2e/plugins.spec.ts`, `e2e/chat.spec.ts`, `e2e/news.spec.ts`, `e2e/polymarket.spec.ts`, `e2e/prediction-hedge.spec.ts` (v3) | Claude Code (Opus) for Jian | Updated for the Plugins and Strategies modals, the /app/prediction page and the single-use approval wording. |
| `docs/screenshots/v3/trackB/*.png` | Claude Code (Opus) for Jian | Track B screenshots at 1440x900 and 390x844 from the dev server (live news and Polymarket feeds, demo portfolio): chat home, signals panel (News and Polymarket), Plugins modal and Add connector, Strategies modal, Settings → Permissions, collapsed sidebar, the Hedge in prediction market page. |
| `server/ens/ens.ts` (resolveAddress), `server/api/eth-read-route.ts` and its test (`?name=`), `src/lib/ens.ts` (fetchEnsAddress) | Claude Code (Opus) for Jian | Track C2: `GET /api/ens?name=x.eth` answers the address a name points to (read-only, same guard and RPC), so an ENS name can be added to a wallet cluster. |
| `src/lib/portfolioModel.ts`, `src/lib/portfolioModel.test.ts` | Claude Code (Opus) for Jian | Track C: positions as platform-typed items (Perps DEX, Spot DEX; Lending, Prediction and Wallet listed with no connector yet), filters, grouping, hedge links (spot to perp with net exposure and drift, or spot to a Polymarket market as a preview) and the rule-based analysis (concentration, unhedged exposure, drift, funding). |
| `src/lib/watchlist.ts` (per-wallet key, ENS label), `src/Console.tsx` (cluster), `src/ConsoleRoutes.tsx`, `src/Settings.tsx` and `src/Chat.tsx` (key) | Claude Code (Opus) for Jian | Track C2: the watchlist becomes a named wallet cluster kept per signed-in wallet; addresses can be added as ENS names (resolved, labelled), and the ticks say which count. |
| `src/PortfolioOverview.tsx`, `src/lib/chatRun.ts` (fixFromPortfolio) | Claude Code (Opus) for Jian | Track C1 and C4: Jupiter-style overview (total value, platform-type and venue filters, positions grouped by platform) and "Analyse portfolio" (rule-based findings plus suggested intents to accept, reject or adjust; accepting states the fix in a chat for approval). |
| `src/LinkMap.tsx` | Claude Code (Opus) for Jian | Track C3: the link map on React Flow (@xyflow/react, MIT): wallets, venues and positions as bubbles sized by value, auto-found pairs dashed; drag a spot bubble onto a perp (net exposure and drift) or onto a Polymarket market dropped from the right panel (preview hedge); news drops attach as context; a form does the same without dragging; links kept per wallet. |
| `e2e/portfolio-v2.spec.ts` | Claude Code (Opus) for Jian | Track C tests (all APIs mocked): overview totals and filters, link by form and by mouse drag with persistence, a market dragged from the panel onto the map, Analyse with Reject and Adjust into a chat, cluster name and ENS add, 390px fit. |
| `docs/screenshots/v3/trackC/*.png` | Claude Code (Opus) for Jian | Track C screenshots at 1440x900 and 390x844 from the dev server on the demo portfolio: overview with filters, link map with a linked SOL pair, analysis with suggested intents, the wallet cluster. |
| `src/PredictionHedge.tsx` (MarketView) | Claude Code (Opus) for Jian | Track D: the prediction page opens on a BTC-first market view: coin tabs, live Hyperliquid price, big Long / Short, live Polymarket odds cards that pick the question, and one line on when the hedge pays and the worst case. The perp leg keeps the normal intent and single-use approval; Polymarket stays preview only. |
| `e2e/prediction-hedge.spec.ts` (market view test) | Claude Code (Opus) for Jian | Track D test: BTC first, odds cards pick the market, the pays-when line, Long is chart-only, coin tabs drive the form. |
| `docs/screenshots/v3/trackD/*.png` | Claude Code (Opus) for Jian | Track D screenshots at 1440x900 and 390x844: the market view and the payoff chart. |
| `src/MarketView.tsx` | Claude Code (Opus) for Jian | Track A8/D: the prediction market view moved into its own module so the landing reuses it without the execute path; optional coin list and odds label. |
| `src/Landing.tsx` (header, hero, integrations strip, footer) | Claude Code (Opus) for Jian | Track A1-A3, A9: header is the logo and one "Try Midbook" button; hero copy left and orbit right, "Hyperliquid first" removed; an integrations strip with logos; a desk-swart-style footer (Born at, nav, Built by, Built on, testnet line) in our own layout and copy. |
| `src/landing/Mocks.tsx` (connect, ask, news), `src/landing/landing.css` | Claude Code (Opus) for Jian | Track A4-A7: scroll snap on large screens (off for reduced motion); Connect animates wallet, signature, then venues lighting up; Ask shows the mascot thinking, the answer card opening and a next-step hint; a News section where an attached story is cited and quoted in the intent's why. |
| `src/landing/HedgeDemo.tsx` | Claude Code (Opus) for Jian | Track A8: the landing's hedge section is the app's market view and payoff chart on fixed example BTC data; nothing fetched, nothing approvable. |
| `e2e/landing.spec.ts` (v3 updates) | Claude Code (Opus) for Jian | Track A tests: one-button header, integrations strip, News section, the market view on the landing, the new footer. |
| `docs/screenshots/v3/trackA/*.png` | Claude Code (Opus) for Jian | Track A screenshots at 1440x900 and 390x844: hero, connect, ask, news, hedge, footer. |
| `docs/HANDOVER_V4.md` | Claude (claude.ai), for Jian | The v4 handover from Jian's feedback on v3: live data everywhere with execution on Hyperliquid testnet only, no dev-speak, no addresses on screen, Tracks 1 to 7 with priority. Added unchanged. |
| `server/news/parse.ts`, `server/news/news.ts`, `src/lib/signals/types.ts`, `src/lib/signals/news.ts` (images) | Claude Code (Opus) for Jian | v4 Track 2: each feed item carries its https picture (media:content, media:thumbnail, an image enclosure or the first img), for image cards. |
| `server/chat/agent.ts`, `server/chat/agent.test.ts`, `server/chat/vite-plugin.ts`, `server/api/chat-route.ts`, `server/api/chat-route.test.ts` | Claude Code (Opus) for Jian | v4 Track 2: POST /api/chat. An OpenRouter tool loop (model from OPENROUTER_MODEL) with read-only tools (positions, funding, Polymarket, news, Uniswap quote, ENS) plus draft_intent and hedge_calculator, which only ask the browser to show a card. NDJSON stream, origin guard, per-IP limit, per-session token cap; without a key it answers not_configured. |
| `src/lib/chatClient.ts`, `src/lib/signals/selection.ts`, `src/AgentTurn.tsx`, `src/lib/chatRun.ts` (agent path), `src/lib/chatStore.ts` (agent and calculator messages), `src/Chat.tsx`, `src/PredictionHedge.tsx` (initial values), `src/index.css` | Claude Code (Opus) for Jian | v4 Track 2: a typed message goes to /api/chat first and falls back to the rule-based chat when the agent is not set up. The reply shows the mascot thinking for about 1.5 s, tool cards one by one, then the answer; a draft_intent becomes the usual intent card (M6 policy, single-use approval) and hedge_calculator opens the editable perp + prediction calculator inline. |
| `server/tokens/coingecko.ts`, `server/tokens/coingecko.test.ts`, `server/api/tokens-route.ts`, `server/polymarket/gamma.ts` (images) | Claude Code (Opus) for Jian | v4 Track 2: GET /api/tokens/trending, CoinGecko trending tokens with price, 24h change and a 7-day sparkline (keyless, cached 5 minutes, guarded like the Polymarket route); Polymarket markets carry their picture. |
| `src/SignalsPanel.tsx` (v4), `src/SelectedChips.tsx`, `src/Sparkline.tsx`, `src/lib/signals/feed.ts`, `src/lib/signals/tokens.ts`, `src/lib/signals/attachments.ts`, `src/Chat.tsx` (home), `src/lib/signals/polymarket.ts` (images) | Claude Code (Opus) for Jian | v4 Track 2, after the Kompose reference: one live Signals feed (news with pictures, Polymarket markets with odds, CoinGecko trending tokens with sparklines) with search, All/News/Predictions/Tokens tabs, infinite scroll and multi-select ticks that attach as chips above the input; "Analyse my portfolio" narrows the feed to the wallet's coins. The empty chat shows prompts from today's news and a trending tokens row; the connector line is gone. |
| `src/PrivyBridge.tsx`, `server/api/config-route.ts`, `src/lib/wallet.ts` (Privy), `src/lib/walletSession.ts` (user id), `src/WalletButton.tsx`, `src/Chat.tsx` (sign-in gate), `server/execute/bundle.test.ts` (Privy-aware), `playwright.config.ts`, `e2e/shell.spec.ts` | Claude Code (Opus) for Jian | v4 Track 2: chatting needs a sign-in. With PRIVY_APP_ID (public id, served by GET /api/config) Privy's modal does email and wallet login, loaded lazily; without it the browser-wallet nonce sign-in stays. Chats, watchlist and cluster name are kept per user id. The sidebar shows an email, an ENS name or "Wallet 1", never an address; chat titles and labels drop addresses too. The bundle guard still bans every signing call in chunks reachable without the Privy loader. e2e runs signed in with a watch-only test wallet. |
| `src/Strategies.tsx`, `src/ConsoleLayout.tsx`, `src/PredictionHedge.tsx`, `src/lib/chatRun.ts`, `e2e/prediction-hedge.spec.ts` (v4) | Claude Code (Opus) for Jian | v4 Track 2: the hedge calculator lives in the chat; /app/prediction redirects to the chat, the sidebar drops the page, and the strategy's "Use in chat" puts the question in the input for the user to send. |
| `e2e/agent-chat.spec.ts` | Claude Code (Opus) for Jian | v4 Track 2: e2e for the model-backed chat on a mocked /api/chat stream: thinking, tool cards, the answer, the intent card through M6, the request body, the inline calculator and the token cap. |
| `src/HedgeShowMe.tsx`, `src/PayoffChart.tsx` (profit zone), `src/AgentTurn.tsx`, `src/PredictionHedge.tsx` (labels), `src/index.css` | Claude Code (Opus) for Jian | v4 Track 2: the payoff chart shades the profit zone and names its range; a "Show me" modal animates both legs landing and the profit band lighting up; the Polymarket leg reads "You place it on Polymarket" with an Open on Polymarket link instead of a preview label. |
| `docs/screenshots/v4/track2/*.png` | Claude Code (Opus) for Jian | v4 Track 2 screenshots at 1440x900 and 390x844: chat home, signals feed with ticked chips, thinking, tool cards and answer, inline calculator with the profit zone, Show me. Live news, odds, prices and tokens; the agent stream is mocked until the OpenRouter key is set. |
| `src/lib/predictions.ts`, `src/lib/breakdown.ts`, `src/lib/breakdown.test.ts`, `src/lib/hyperliquid.ts` (prevDayPx) | Claude Code (Opus) for Jian | v4 Track 4: Polymarket positions per address from the keyless data API (v2), the overview breakdown by category and platform, and 24h movers from the HL mark vs prevDayPx. |
| `src/PortfolioSections.tsx`, `src/Console.tsx` (v4 tabs), `src/PortfolioView.tsx` (part), `src/Snapshot.tsx` (container query), `src/AnalysePanel.tsx` (was PortfolioOverview.tsx), `src/ConsoleLayout.tsx` (Signals label), `src/lib/portfolioModel.ts` (short unhedged list), `src/lib/predictions.ts` (dust) | Claude Code (Opus) for Jian | v4 Track 4: the portfolio page after Jupiter [09][10]: a header with the cluster name, wallet count dropdown and Watch-only chip; tabs Overview (net worth chart, breakdown by category and platform, top holdings, gainers and losers heat map, Analyse, insights and a news column), Positions (holdings, perps and hedge groups, Polymarket positions), Link map and Activity (the audit log, moved out of the page body). Wallets show a nickname, ENS name or "Wallet N", never an address. Analyse gains "Ask the agent", which runs the OpenRouter agent in a new chat. |
| `src/LinkMap.tsx` (Auto-link), `src/lib/portfolioModel.ts` (autoPairs), `src/lib/breakdown.test.ts` (autoPairs) | Claude Code (Opus) for Jian | v4 Track 4: Auto-link on the link map pairs each spot holding with a short perp on the same coin and wallet, shows drift per pair and outlines what is left unhedged; wallets are named, Polymarket links lose the preview wording. |
| `e2e/*.spec.ts` (v4 Track 4 tabs), `e2e/fixtures/mock-info.ts` | Claude Code (Opus) for Jian | v4 Track 4: specs open the tab they test (?tab=positions or ?tab=activity, or click the tab), wallets are checked by name, and the info mock also answers the Polymarket positions read with an empty list. |
| `docs/screenshots/v4/track4/*.png` | Claude Code (Opus) for Jian | v4 Track 4 screenshots at 1440x900 and 390x844 on live data (a public Hyperliquid wallet with 7 perps and spot, plus a public Polymarket holder): Overview, Positions, Link map after Auto-link, Activity. |
| `src/PredictionHedge.tsx` (readOnly), `src/lib/predictionHedge.ts` (why wording), `src/lib/predictionHedge.test.ts` | Claude Code (Opus) for Jian | v4 Track 1: the calculator gains a read-only mode for the landing (live price and odds, the perp leg handed to the app), and the Polymarket leg says you place it rather than "Preview only". |
| `src/landing/Live.tsx`, `src/Landing.tsx` (v4), `src/landing/Orbit.tsx`, `src/landing/landing.css` (snap, hero), `e2e/landing.spec.ts`, `e2e/smoke.spec.ts`; removed `src/landing/Mocks.tsx`, `src/landing/HedgeDemo.tsx` | Claude Code (Opus) for Jian | v4 Track 1: landing after [01]: New pill, smaller headline, one Try Midbook button, three features on the right, five partner marks (no Telegram, x402 or MCP). Scroll-snap sections on desktop. Connect and Ask are scripted walk-throughs (sign in, watch-only by nickname, venues Active; thinking, tool cards, answer, intent with its permission and single-use session key, Approve, filled, Hedera receipt). News, Signals and the hedge calculator read live sources. Trust fills one screen; the footer is logo, three links, Built on and one line. |
| `docs/screenshots/v4/track1/*.png` | Claude Code (Opus) for Jian | v4 Track 1 screenshots at 1440x900 and 390x844: hero, Connect and Ask at their last step, live News, Signals and calculator, Trust, footer. |
| `src/lib/audit/postEvent.ts` (session keys), `src/lib/audit/postEvent.test.ts` | Claude Code (Opus) for Jian | v4 Track 3: each approval token the browser holds is listed as a session key (intent, scope, expiry; never the token), and revoke rejects the intent on the server. |
| `src/PermissionsCard.tsx` (approval modes, SessionKeys) | Claude Code (Opus) for Jian | v4 Track 3: Permissions shows Always ask and a greyed Auto within caps (testnet, coming soon), and the active session keys with Revoke. |
| `src/SettingsModal.tsx` (was `src/Settings.tsx`), `src/PluginsPanel.tsx` (replaces `src/Plugins.tsx`), `src/StrategiesPanel.tsx` (was `src/Strategies.tsx`), `src/ConsoleRoutes.tsx`, `src/ConsoleLayout.tsx` (account menu), `src/ConsoleModal.tsx`, `server/api/connectors-route.ts` (summaries), `e2e/plugins.spec.ts`, `e2e/polymarket.spec.ts`, `e2e/news.spec.ts`, `e2e/shell.spec.ts`, `e2e/chat.spec.ts`; removed `src/lib/connectorSetup.ts` | Claude Code (Opus) for Jian | v4 Track 3, after [02] and [03]: one Settings modal (Account, Billing, Appearance, Permissions, Plugins, Strategies) opened from the sidebar account menu; /app/plugins and /app/strategies land on their section. Plugins: Active and Not active lists with All/Connectors/Skills and search, four greyed venues on the way, and a connect flow per plugin (tabs across the top, a live check instead of a Test button, Link account by nickname, numbered steps with mini screenshots). Strategies: an animated step diagram (inputs, checks, your approval, execute) and Use in chat. |
| `docs/screenshots/v4/track3/*.png` | Claude Code (Opus) for Jian | v4 Track 3 screenshots at 1440x900 and 390x844: Account, Permissions, Plugins list, Hyperliquid and Polymarket connect flows, Strategies, Billing. |
| `src/lib/audit/audit.ts` (session_ledger), `src/lib/audit/summary.ts`, `src/AuditLog.tsx`, `server/api/audit-route.ts`, `server/api/audit-route.test.ts`, `server/hcs/service.ts` | Claude Code (Opus) for Jian | v4 Track 6: a session_ledger audit event (a trail SHA-256 and counts, no text), accepted from the browser without an approval token and posted once per session and trail. |
| `src/lib/audit/receipt.ts`, `src/lib/audit/receipt.test.ts`, `src/lib/audit/postEvent.ts` (receipts, postLedger) | Claude Code (Opus) for Jian | v4 Track 6: each recorded message gets a receipt (its SHA-256, kept by intent or session); Verify re-reads the message from the public testnet mirror node and checks the hash. |
| `src/lib/ledger.ts`, `src/lib/ledger.test.ts` | Claude Code (Opus) for Jian | v4 Track 6: the agent ledger trail (news cited, markets read, tool reads, intents, permission in force), its hash, and the on-chain event (hash and counts only). |
| `src/HederaReceipt.tsx`, `src/SessionLedger.tsx`, `src/Chat.tsx`, `src/PredictionHedge.tsx`, `e2e/chat.spec.ts`, `e2e/fixtures/mock-audit.ts` | Claude Code (Opus) for Jian | v4 Track 6: Receipt on Hedera on every intent card (rows, hashes, Verify with a green tick or the reason, HashScan) and the agent ledger at the foot of a chat (Anchor on Hedera, its receipt, the trail). The e2e mocks the mirror node byte for byte and tampers with one message. |
| `docs/screenshots/v4/track6/*.png` | Claude Code (Opus) for Jian | v4 Track 6 screenshots at 1440x900 and 390x844: a verified Receipt on Hedera on an intent, and an anchored, verified agent ledger with its trail. |
| `server/defi/defi.ts`, `server/defi/defi.test.ts`, `server/eth.ts` (from), `server/api/eth-read-route.ts` (defi), `server/quote/vite-plugin.ts`, `server/prod-server.ts`, `.env.example`, `deploy/midbook.env.example`, `CLAUDE.md` | Claude Code (Opus) for Jian | v4 Track 5: keyless eth_call reads of Uniswap v3 LP positions (Multicall3 for ids, positions, tokens and pools; a static collect as the owner for fees) and Aave v3 WETH/USDC rates, served as GET /api/defi/lp and /api/defi/aave with the quote guards and a 60 s cache. |
| `src/lib/lp.ts`, `src/lib/marginLoop.ts`, `src/lib/lp.test.ts`, `src/lib/hyperliquid.ts` (fetchMarket) | Claude Code (Opus) for Jian | v4 Track 5: LP positions oriented to dollars per volatile token (range, in range, value, fees, delta, IL vs HODL from an entry price) and the spot-margin loop (health factor, both liquidation prices, net APY, warnings). |
| `src/LpPage.tsx`, `src/ConsoleRoutes.tsx`, `src/ConsoleLayout.tsx`, `src/PredictionHedge.tsx` (exports the perp leg card, no M6 wording), `e2e/lp.spec.ts` | Claude Code (Opus) for Jian | v4 Track 5: /app/lp, LP and margin: live Uniswap v3 positions with a range bar, fees, delta and IL vs HODL, a hedge % slider sizing the Hyperliquid short, and the spot-margin loop on live Aave and funding rates. Hedge it states a testnet perp intent; the LP and borrow are steps you do. |
| `docs/screenshots/v4/track5/*.png` | Claude Code (Opus) for Jian | v4 Track 5 screenshots at 1440x900 and 390x844 on live data: a real Uniswap v3 WETH/USDC position with its hedge, and the spot-margin loop on live Aave and Hyperliquid rates. |
| `server/ens/ens.ts` (agent records), `server/ens/ens.test.ts`, `server/api/eth-read-route.ts` (agent=1), `src/lib/ens.ts` (fetchAgentEns), `.env.example`, `deploy/midbook.env.example` | Claude Code (Opus) for Jian | v4 Track 7: the agent's ENS name can be read on Sepolia (MIDBOOK_AGENT_ENS_CHAIN=sepolia) with its description, url, hedera-topic and permissions text records; /api/ens?agent=1 serves them. |
| `src/AgentChip.tsx`, `src/ConsoleLayout.tsx` (chip), `src/HederaReceipt.tsx` (agent line), `src/SettingsModal.tsx` (records), `e2e/ens.spec.ts` | Claude Code (Opus) for Jian | v4 Track 7: the agent's ENS name in the console sidebar (records on click), on every Hedera receipt, and in Settings, Account. |
| `docs/ENS_AGENT.md` | Claude Code (Opus) for Jian | v4 Track 7: operator steps to register the agent's Sepolia subname and its text records in the ENS app, and the env to point Midbook at it. |
| `docs/screenshots/v4/track7/*.png` | Claude Code (Opus) for Jian | v4 Track 7 screenshots at 1440x900 and 390x844: the agent chip with its records, and Settings, Account. The agent answer is mocked with the proposed records until the Sepolia name is registered. |
| `e2e/landing.spec.ts` (clock) | Claude Code (Opus) for Jian | Fast-forward the landing demos' step timers with Playwright's clock instead of waiting about 23 s of real time, which left the 1440 test at the edge of its 30 s timeout. |
| `src/lib/chatRun.ts` (book target), `src/lib/chatTrends.ts`, `e2e/chat.spec.ts`, `e2e/polymarket.spec.ts` | Claude Code (Opus) for Jian | v4 polish: a chat with no wallet read checks the first counted wallet in your book; trends with nothing read asks for a wallet instead of using demo positions. |
| `src/lib/chatRoute.ts`, `src/lib/chatAgent.ts`, `src/SuggestionCards.tsx`, `src/PredictionHedge.tsx`, `e2e/shell.spec.ts`, `CLAUDE.md` | Claude Code (Opus) for Jian | v4 polish: no dev-speak or preview labels in the chat's fallback replies, the caps card, the suggestion badge and the perp-leg note. |
| `src/BrandMark.tsx` (real marks) | Claude Code (Opus) for Jian | v4 polish: the real Hyperliquid and Uniswap marks (@web3icons/core 4.0.62, MIT) and Polymarket's own mask icon replace the letter tiles. |
| `src/SuggestionCards.tsx` (mark) | Claude Code (Opus) for Jian | v4 polish: hedge-idea cards show the Polymarket mark instead of a POLY letter tile. |
| `docs/screenshots/v4/polish/*.png` | Claude Code (Opus) for Jian | v4 polish screenshots: before (deployed main) and after at 1440 and 390, on live data. |
| `server/api/connectors-route.ts` (label), `src/lib/signals/suggest.ts` (why) | Claude Code (Opus) for Jian | v4 polish: the Polymarket capability and the suggestion's why say Suggestion instead of Preview. |
| `src/lib/chatRun.ts` (agent context), `e2e/agent-chat.spec.ts` | Claude Code (Opus) for Jian | v4 polish: the chat agent reads your book's first counted wallet before the sign-in wallet (a Privy email sign-in wallet is empty). |
| `docs/screenshots/v4/e2e-deployed/*.png` | Claude Code (Opus) for Jian | End-to-end run on the deployed main build (Dec 6): Privy login modal, LLM chat with tool calls, intent, approval, Hyperliquid testnet fill, Hedera receipt verified, and the agent's Sepolia ENS name in the sidebar, receipt and Settings. |
| `src/TokenIcon.tsx`, `src/assets/tokens/*.svg` | Claude Code (Opus) for Jian | Coin marks: BTC, ETH, SOL from @web3icons/core 4.0.62 (MIT), HYPE uses the Hyperliquid mark |
| `src/landing/HedgeBuilder.tsx` | Claude Code (Opus) for Jian | v5 landing hedge builder: coin and side, several prediction legs, three lines in dollars, one CTA |
| `src/landing/ProductStrip.tsx`, `src/assets/shots/*.jpg` | Claude Code (Opus) for Jian | v5 product strip: real app screens (Playwright captures of the app with live data, resized) |
| `docs/screenshots/v5/*.png` | Claude Code (Opus) for Jian | v5 demo polish screenshots at 1440 and 390 (Playwright, local build, live data) |
| `src/lib/historyCache.ts` | Claude Code (Opus) for Jian | v6 Net PnL cache: one shared request per wallet and range, kept an hour, warmed from the landing for the demo wallet |
| `src/lib/hedgeImpact.ts`, `src/lib/hedgeImpact.test.ts` | Claude Code (Opus) for Jian | v6 intent in dollars: hold, loss on a 10% drop, what the short pays, net |
| `src/AppSkeleton.tsx`, `src/loadConsole.ts` | Claude Code (Opus) for Jian | v6: the console shell while /app loads, and the console bundle shared so the landing can prefetch it |
| `docs/screenshots/v6/*.png` | Claude Code (Opus) for Jian | v6 demo screenshots at 1440 and 390 (Playwright; the chat hedge from a local prod build with live testnet keys) |
| `docs/DEMO_SCRIPT.md` | Claude Code (Opus) for Jian | v6 demo script: three beats, what to say and what to click, read by Jian in his own voice |
| `docs/PRIZES.md`, `docs/WALLET_DATA_COMPARE.md`, `docs/prompts/v6-demo.md` | Claude Code (Opus) for Jian | v6 write-ups: prize mapping (requirement text to paste, ethglobal.com refused automated reads), wallet data API comparison (from public docs, not re-checked live), the v6 task prompt |
| `e2e/demo-wallet.spec.ts` | Claude Code (Opus) for Jian | v7: fresh signed-out Portfolio and LP open on the demo book; the signals panel widens by the drag distance |
| `FEEDBACK.md`, `docs/ENS_RECORDS.md` | Claude Code (Opus) for Jian | v7: Uniswap developer feedback; the ENS text records to publish on midbook.eth (values, ENS app steps, a cast loop) |
| `docs/SUBMISSION.md`, `docs/prompts/v7-demo.md`, `docs/screenshots/v7/*.png` | Claude Code (Opus) for Jian | v7: paste-ready submission text, the v7 task prompt, v7 screenshots (Playwright on the live URL, fresh contexts) |
| `src/Intro.tsx` | Claude Code (Opus) for Jian | v7: /intro, five silent auto-advancing slides from the landing beats for screen recording |
| `server/vercel.ts`, `scripts/vercel-build.mjs` | Claude Code (Opus) for Jian | Vercel: the prod handler as one /api function; Build Output API v3 for vercel deploy --prebuilt |
| docs/submission/logo-512.png, cover-640x360.png, 0{1,2,4,5,6,8}-*-1440.png | Claude Code | Hackathon submission images: logo is public/favicon.svg on #0B0F14 at 512px; cover is the live landing hero at 1280x720 scaled to 640x360; 01 retaken on the live site after the PnL loaded; 02, 04, 08 copied from docs/screenshots/v7; 05 and 06 cropped from docs/screenshots/v6/02-chat-hedge-fill-1440.png (05 is the top of the chat with the sidebar and signals panel from the same capture pasted in). |
| `docs/video/CUES.md` | Claude Code (Opus) for Jian | v8: per-clip durations and speaking cues from the Playwright recording marks |
| `docs/prompts/track2-perf.md`, `src/landing/HedgeBuilder.tsx`, `src/PredictionHedge.tsx`, `src/ConsoleRoutes.tsx`, `server/prod-server.ts`, `server/prod.test.ts`, `server/api/polymarket-route.ts`, `server/api/polymarket-route.test.ts`, `server/api/tokens-route.ts`, `server/api/news-route.ts`, `server/api/news-route.test.ts`, `server/api/eth-read-route.ts` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Track 2 post-hackathon performance sprint: the task prompt, plus lazy-loading recharts/Console/Privy/Hedera SDK and in-flight dedupe edits |
| `server/inflight.ts`, `server/inflight.test.ts` | Claude Code (Sonnet), prompted by Talos (Grok Bot) | Track 2: concurrent cache misses on read-only upstream routes share one request |
| `docs/prompts/track1-sec.md`, `docs/SECURITY_AUDIT.md`, `package.json`, `pnpm-lock.yaml`, `server/security-headers.ts`, `server/static.ts`, `server/prod-server.ts`, `server/prod.test.ts`, `scripts/vercel-build.mjs`, `scripts/vercel-config.ts`, `scripts/vercel-config.test.ts`, `server/api/chat-route.ts`, `server/api/chat-route.test.ts`, `server/mcp/rpc.ts`, `server/mcp/http.ts`, `server/mcp/mcp.test.ts`, `src/lib/signals/feed.ts`, `src/lib/signals/feed.test.ts`, `src/lib/signals/news.ts`, `src/lib/chatStore.ts`, `src/lib/chatStore.test.ts`, `.env.example`, `deploy/midbook.env.example`, `README.md` | Claude Code (Opus), prompted by Talos (Grok Bot) | Track 1 (post-hackathon security sprint, PR A): the task prompt (verbatim), the audit and the non-execution hardening it drove (deps overrides, security headers and Vercel parity, chat token caps, MCP JSON-RPC validation, stored-link re-checks) |
| `server/security-headers.ts` | Claude Code (Opus), prompted by Talos (Grok Bot) | Track 1 security: one security header set (nosniff, Referrer-Policy, X-Frame-Options, a load-nothing CSP with frame-ancestors, Permissions-Policy) sent on every prod response |
| `scripts/vercel-config.ts`, `scripts/vercel-config.test.ts` | Claude Code (Opus), prompted by Talos (Grok Bot) | Track 1 security: the Vercel Build Output routes, now adding the prod security headers to static files too |
| `src/lib/signals/feed.test.ts` | Claude Code (Opus), prompted by Talos (Grok Bot) | Track 1 security: the cached signals feed is parsed again on read, so stored links and images pass the same checks as a fresh reply |
| `docs/SECURITY_AUDIT.md` | Claude Code (Opus), prompted by Talos (Grok Bot) | Track 1 security: audit scope, method, findings table (SA-01 to SA-21), pnpm audit before/after, verified-OK list |
