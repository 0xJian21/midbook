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

Authors: human, Claude Code, Cursor agent, Cursor cloud agent. Add a row in the same commit as each new file.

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

Follow-up review prompt (Claude Code, fresh session, `/code-review`, Dec 4): review the M4 diff for wrong size/side/rounding math, approving a denied draft, trusting stale or corrupt localStorage, made-up numbers, anything that could reach the exchange or touch keys, and hollow tests; fix real findings with a test. One fix (38ec616: stored cards only render for groups still shown); the other six findings were left with reasons in the PR.

### M5 Telegram bot (Claude Code)

See `docs/prompts/m5.md` for the full prompt.

Follow-up prompt (Claude Code, Dec 4): chunk `/status` under 4096 characters and add the env-gated one-shot demo drift alert. See `docs/prompts/m5-status-chunk.md` for the full prompt.

Follow-up (Dec 4): `sendMessage` returns the Telegram `message_id` so `run.ts` can log `Demo alert delivered message_id=…` (no chat id, no text). `/status` logs `Answered /status` after every chunk is sent. Author: Claude Code / Talos, on the M5 branch.

Follow-up (Dec 4): persisted getUpdates offset (`server/telegram/offset.ts` and tests). Author: Claude Code. Prompt: `docs/prompts/m5-bot-reliability.md`, which is also recorded here as the prompt for all of the bot-reliability follow-up.

Follow-up (Dec 4): single-instance pid lock for the poller (`server/telegram/lock.ts` and tests). Author: Claude Code.

Follow-up (Dec 4): `deleteWebhook`/`hasWebhook` in the Telegram API client and fake, and type-only log lines for accepted updates and answered callbacks in `bot.ts`, with tests. Author: Claude Code.

Follow-up (Dec 4): `server/telegram/pollLoop.ts` and tests (non-blocking getUpdates loop, offset persistence wiring, webhook clearing, error classification), and `run.ts` wired to the lock, offset and loop. Author: Claude Code.
Interrogate prompt (Claude Code TUI, `/pstack:interrogate`, Sonnet plus one Opus adversary, Dec 4): attack the server side of the HCS audit log (scripts, `server/hcs/`, `/api/audit` GET-only, tripwire, secret leakage into dist/logs/errors, the 25-post cap, testnet only). Finding 1 accepted: the tripwire missed side-effect imports, `import.meta.glob`, destructured env and non-TS files; failing tests first (7ce3632), then the scanner now checks every file under `src/` (13a8adf). Finding 2 (cap resets per `hcs:post` run) rejected as documented per-process runaway guard on testnet; PLAN now says so (e1b348d).
Follow-up (Dec 4, Talos, after the Claude Code reliability pass): `runPollLoop` was confirming updates to Telegram (raising the getUpdates offset) before the handler finished, so a crash mid-batch could skip them. The loop now long-polls at the last *persisted* offset and ignores in-flight ids, so a slow /status does not stall new messages and a restart does not skip. Author: Talos (direct edit, Claude session at 90%).
