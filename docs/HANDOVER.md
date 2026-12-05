# Midbook handover

This is for Jian, carrying the work on after the hackathon build run. Everything here comes from the repo at the commit below. Read [SPEC](SPEC.md) (the security model) and [PLAN](PLAN.md) first. The repo rules are in `CLAUDE.md`.

## Current state (Dec 5, 2026, MYT)

- **`main` HEAD:** `bea4367` (merge of #58, the submission audit). Open on top of it: the docs PR from branch `final-docs` (this file, README, DEMO_SCRIPT).
- **Fresh-clone CI at `9eba672`** (from [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md)): install, typecheck, lint (0 errors), build pass; Vitest 1093 tests in 56 files, Playwright 113. Re-run on the final commit before submitting.
- **Merged today (Dec 5 MYT):** #46 (the intent card sizes at the live testnet price via the read-only `GET /api/execute-preview`), #49 (`PW_PORT` for Playwright), #50 (option C design note, [OPTION_C.md](OPTION_C.md)), #51 (the prod-server test flake and the Vite configLoader warning), #52 (#40 follow-ups: the testnet order size field on every build, demo notes, reinstall on deploy, ledger tests), #53 (random intent ids and approval-token renewal), #54 (landing copy for M7, plus the `/slides` pitch deck), #55 (Telegram `/explain`), #56 (`/api/quote` and `/api/ens` on the production server, with guards), #57 (console polish for the video), #58 (submission audit: [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md), status fixes in PLAN, SPEC and KEYS, the execute-preview names in both env templates, backfilled attribution rows). Also merged late on Dec 4: #33 (approval token, execute origin allowlist and rate limit), #44, #45, #47 and #48.
- **Works end to end, live data:** paste a public Hyperliquid address into `/app` to see spot balances, perp positions and marks (public info API, no keys). Also live: hedge groups with drift, funding and liquidation distance; the Snapshot card (funding minus fees); the multi-address watchlist; Explain (OpenRouter when `OPENROUTER_API_KEY` is set, rule-based text otherwise); intents with the M6 caps verdict, plus approve and reject; the Hedera testnet HCS audit log with HashScan links (topic `0.0.11719294`); ENS names and the Uniswap v3 ETH quote (both read-only); the Telegram bot (`/status`, `/explain`, alerts, approve and reject, all posted to the same audit log); read-only MCP (`group_summary`, `explain_group`) and the unpaid x402 402 gate.
- **Testnet execute (M7):** one approved, M6-allowed intent becomes one IOC order on Hyperliquid **testnet only**. The box's testnet API wallet signs it (the option B demo signer). Proven live on Dec 4 at 4:28 PM MYT: order 66472463345, HCS seq 15 (intent), 16 (approved), 17 (executed). Mainnet is blocked in code.
- **Demo vs live:** `/app?demo=1` shows invented figures labelled "Demo data". The landing page, `/slides` and demo mode need no env.
- **Not built:** option C (a per-intent one-time key approved by a wallet), a wallet signing prompt, x402 settlement (the endpoint returns 402 with an empty `accepts`), a close-position action in the console (`pnpm hl:close` is the CLI path), stating an intent from Telegram, and any mainnet trade.

### Public demo hosting

- The public demo runs from Jian's Mac: `pnpm start` on `127.0.0.1:3300` from a detached worktree, behind a Cloudflare quick tunnel. The `trycloudflare.com` URL changes whenever the tunnel restarts. The current URL is in `/Users/jianwei/dev/midbook-wt/run/url.txt` on that Mac. Put the current URL in the submission form, and check it again just before submitting.
- It runs with no `.env`. So: no Hedera posting (the audit GET still works from the public mirror, but an approve shows "could not be recorded" and Execute is never offered); no LLM (Explain is rule-based); `/api/execute` would answer `not_configured`. The Uniswap quote and ENS work, because they are keyless.
- The VPS was not used (Jian said not to, for now). The plan for it is in [DEPLOY.md](DEPLOY.md), with the files in `deploy/`.
- Live testnet execute and Hedera posting need `pnpm dev:testnet` with Jian's local `.env`, on his own machine.

## What's left, in priority order

1. **Record and upload the demo video (#34).** The script is [DEMO_SCRIPT.md](DEMO_SCRIPT.md): about 2:35, or about 3:00 with the optional live testnet step 4b. Recording and upload are Jian's.
2. **The ETHGlobal submission form (#43)**, due 1:00 AM MYT, Dec 7, 2026: the repo link, the video link, the hosted demo URL (see above), the sponsor tracks (Hedera, Uniswap, ENS), and the AI attribution ([AI_ATTRIBUTION.md](../AI_ATTRIBUTION.md)). The form checklist and a draft honesty block to paste are in [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md).
3. **#36 (stale status text in docs):** the README and DEMO_SCRIPT parts are done in the `final-docs` PR. PLAN, SPEC and KEYS were fixed in #58. Close #36 once the `final-docs` PR merges.
4. **#39 (pending features):** option C and the rest of the ranked list in [OPTION_C.md](OPTION_C.md). Post-hackathon.

### Decisions for Jian

- **Step 4b in the video:** include the live testnet execute (one real ~$15 order on testnet, needs your OK for that run and `pnpm hl:close --coin SOL` afterwards), or show only the Dec 4 run in the audit log (seq 15 to 17)?
- **Slides copy:** slide 7 says the Uniswap and ENS reads are served "by the dev server" (since #56, the production server serves them too). Slide 9 lists "Explain in Telegram" as planned (`/explain` shipped in #55; Explain next to each alert has not). Fix `src/Slides.tsx` before recording, or leave both as they are? The script avoids both lines.
- **Hosted demo:** keep the quick tunnel (the URL changes on restart) or move to a named tunnel or the VPS before judging? Keep it secret-free (recommended: no Hedera operator, no `HL_TESTNET_AGENT_KEY`), or give it the Hedera operator so judges can post events (25 posts per process, testnet only)?
- **Option C:** build it after the hackathon, or keep the option B demo signer? See the decisions list in [OPTION_C.md](OPTION_C.md).

## Done (M0 to M12, with merged PRs)

| Milestone | What | PRs |
| --- | --- | --- |
| M0 | Scaffold: Vite, React, TS, Tailwind, shadcn/ui, Playwright | direct commits to main before the PR flow; CI added in #2 |
| M1 | Read-only portfolio console; M1b watchlist; M1c snapshot | #3, #17, #18 |
| M2 | Hedge-group view | #4 |
| M3 | Explain (net-PnL framing, OpenRouter, demo/live labels) and its guard | #7, #12, #14 |
| M4 | Intent and approve, no execution (drafts renamed to intents) | #13, #25 |
| M5 | Telegram bot, double-reply fix, audit wiring, `/explain` | #16, #19, #22, #55 |
| M6 | Caps and allowlist policy | #9 |
| M7 | Execute on Hyperliquid testnet (option B), hardening, live-price preview, order size field, token renewal; option C design note | #31, #6, #33, #46, #52, #53, #50 |
| M8 | Hedera HCS audit log and draft events | #11, #15 |
| M9 | Uniswap quotes (read-only), on the production server too | #26, #56 |
| M10 | ENS identity (read-only), on the production server too | #29, #56 |
| M11 | MCP and x402 (read-only demo, unpaid 402), MCP polish | #30, #32 |
| M12 | Landing, `/slides` deck, design pass, accurate security copy, docs, handover | #5, #8, #10, #20, #44, #47, #48, #54 |
| Infra and polish | Deploy plan and files, production API server, trust-proxy, console and chart polish, test and config fixes, `PW_PORT` | #21, #27, #28, #23, #24, #45, #51, #57, #49 |

## How to run, test and deploy

```
pnpm install
pnpm dev                 # Vite dev server: /, /app, /app?demo=1, /slides
pnpm dev:testnet         # the same, with .env loaded (Hedera operator, testnet demo signer)
pnpm typecheck && pnpm lint
pnpm build               # typecheck + production build
pnpm test:unit           # Vitest
pnpm test                # Vitest, then Playwright
pnpm start               # production server after pnpm build: dist/ plus the API routes
pnpm bot                 # Telegram bot, long polling, one poller only
pnpm mcp                 # stdio MCP server (read-only); pnpm mcp:smoke is the opt-in live check
pnpm quote:smoke         # opt-in live Uniswap quote check
pnpm ens:smoke           # opt-in live ENS check
pnpm hcs:create-topic    # once; skips if a topic id is set
pnpm hcs:post --address 0x… --underlying HYPE --spot <usd> --perp <usd>
pnpm hl:close --coin SOL # one reduce-only IOC on testnet (operator only)
pnpm test:live:m7        # places one real ~$15 testnet order; only with Jian's OK, not in CI
```

Playwright starts its own dev server on port 5173. Set `PW_PORT` to run several checkouts side by side, for example `CI=1 PW_PORT=5221 pnpm exec playwright test e2e/smoke.spec.ts`.

CI (`.github/workflows/ci.yml`) runs on PRs and on pushes to main: `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `build`, `test`. Before a merge, reproduce it on a fresh clone:

```
rm -rf /tmp/mbci && git clone -q <repo> /tmp/mbci && cd /tmp/mbci && git checkout -q <branch> \
  && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test
```

`pnpm test` rewrites the tracked screenshots in `docs/screenshots`. Run `git checkout -- docs/screenshots` afterwards unless you meant to update them.

**Deploy (VPS, not done):** the plan is in [DEPLOY.md](DEPLOY.md) and the files are in `deploy/` (systemd units, nginx site, env template). Run `pnpm build`, then run `pnpm start` and `pnpm bot` as separate services behind nginx or Caddy with TLS. Set `MIDBOOK_TRUST_PROXY=1` behind the proxy, and keep env in a root-owned `EnvironmentFile`. Leave `HL_TESTNET_AGENT_KEY` unset on a public host unless you decide otherwise. After every update, run `pnpm install --frozen-lockfile` before restarting.

## Env var names (names only)

Never put values in the repo, logs or prompts. Never give a secret a `VITE_` name. All of these are server-side only (`server/`, `scripts/`) and listed in `.env.example` (and `deploy/midbook.env.example`), except `M7_LIVE_COIN` and `PW_PORT`.

- Explain: `OPENROUTER_API_KEY`, `MIDBOOK_LLM_MODEL`, `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` (also gates execute, execute-preview, quote, ENS, Polymarket and news), `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`, `MIDBOOK_TRUST_PROXY`
- Production server: `MIDBOOK_SERVER_HOST`, `MIDBOOK_SERVER_PORT`, `MIDBOOK_DIST_DIR`
- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_CHAT_ID`, `TELEGRAM_WATCH_ADDRESSES`, `TELEGRAM_POLL_SECONDS`, `TELEGRAM_DEMO_ALERT`, `TELEGRAM_OFFSET_FILE`, `TELEGRAM_LOCK_FILE`
- Hedera (testnet only): `HEDERA_ACCOUNT_ID`, `HEDERA_PRIVATE_KEY`, `HEDERA_TOPIC_ID`, `MIDBOOK_AUDIT_OFFLINE`
- Ethereum read-only (Uniswap quote, ENS): `MIDBOOK_ETH_RPC_URL`, `MIDBOOK_AGENT_ENS`, `MIDBOOK_QUOTE_RATE_LIMIT`, `MIDBOOK_QUOTE_RATE_WINDOW_MS`, `MIDBOOK_ENS_RATE_LIMIT`, `MIDBOOK_ENS_RATE_WINDOW_MS`
- Signals read-only (Polymarket trends, news RSS; no keys): `MIDBOOK_POLYMARKET_RATE_LIMIT`, `MIDBOOK_POLYMARKET_RATE_WINDOW_MS`, `MIDBOOK_NEWS_RATE_LIMIT`, `MIDBOOK_NEWS_RATE_WINDOW_MS`
- M7 testnet execute: `HL_TESTNET_AGENT_KEY`, `HL_TESTNET_MASTER_ADDRESS`, `MIDBOOK_EXECUTE_RATE_LIMIT`, `MIDBOOK_EXECUTE_RATE_WINDOW_MS`, `MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT`, `MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS`. The live spec only: `M7_LIVE_COIN`
- Playwright only: `PW_PORT`

## Claude Code workflow notes

- Commit identity is `0xJian21` with the GitHub noreply email, set in each worktree's repo-local git config. Check with `git config --local --get user.email`. No `Co-Authored-By` or other trailers.
- Run `gh` as 0xJian21: `GH_TOKEN=$(gh auth token -u 0xJian21) gh pr create …`.
- Use one git worktree per task, under `/Users/jianwei/dev/midbook-wt/`. Use `git -C <path>` rather than `cd` for destructive git commands. Give parallel Playwright runs different `PW_PORT` values.
- Start Claude runs with secret envs unset (for example `env -u OPENROUTER_API_KEY -u TELEGRAM_BOT_TOKEN -u HEDERA_PRIVATE_KEY -u HL_TESTNET_AGENT_KEY claude -p …`), and never ask Claude to read `.env`. Prompts say "names only".
- Merge commits only: no rebase, no squash, no amend, no force-push. Keep commits small and focused, one logical change each.
- Every AI-written file gets a row in `AI_ATTRIBUTION.md` in the same commit. Record new prompts under `docs/prompts/`.
- Run the fresh-clone CI sequence above before opening a PR, and verify UI changes with Playwright.
- Testnet or mocked only. A mainnet order or any fund movement needs your explicit OK each time.

## Ready-to-paste prompts (open issues)

#34 has no prompt: the script is done and the recording is Jian's.

### #43: ETHGlobal Agentic Markets submission checklist (due 1:00 AM MYT, Dec 7, 2026)

```text
You are in the Midbook repo. Read CLAUDE.md, README.md, AI_ATTRIBUTION.md and docs/HANDOVER.md.
Task: audit submission readiness without changing code. (1) List tracked files missing from AI_ATTRIBUTION.md. (2) Grep tracked files for key-shaped strings and for the words quantum-proof and AI-proof used as claims (report file and line, never print a secret value). (3) Check that the README and HANDOVER links resolve to existing files. (4) Check that each sponsor claim (Hedera HCS, Uniswap quote, ENS, Hyperliquid, MCP/x402) matches code and tests. Write the findings as a short list; fix only broken links and missing attribution rows, in small commits. Never push to main, no trailers, never read or print env values.
```

### #39: Pending features (option C first)

```text
You are in the Midbook repo. Read CLAUDE.md, docs/SPEC.md (security model), docs/PLAN.md M7, docs/KEYS.md and docs/OPTION_C.md.
Only start once Jian has answered the "Decisions for Jian" list in docs/OPTION_C.md. Task: build option C on Hyperliquid TESTNET as designed there: server-generated per-intent key, a wallet-signed approveAgent shown in words first, one M6-gated order, the key never stored. Start with the mocked tests listed in OPTION_C.md. Any new dependency (a wallet library) needs Jian's OK first. Never read or print env values, never place orders without Jian's OK for that run, never push to main, no trailers, merge commits only. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test, and add AI_ATTRIBUTION.md rows.
```

### #36: Refresh stale status text in docs

```text
You are in the Midbook repo. Read CLAUDE.md. Run git log --merges --format='%h %s' and compare with the status lines in docs/PLAN.md, docs/SPEC.md, docs/KEYS.md, docs/DEMO_SCRIPT.md, README.md and src/Slides.tsx.
Task: correct every stale status line (awaiting review, not yet run, planned not built, dev server only) that the merged history or code contradicts; keep real caveats such as testnet only, option C not built, x402 settles no payment. Verify each claim in code before editing. Small commits, AI_ATTRIBUTION.md rows, no trailers, never push to main. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test.
```
