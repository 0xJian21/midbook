# Midbook handover

For Jian, carrying on alone after the hackathon build run. Facts here come from the repo at the commit below. Read [SPEC](SPEC.md) (security model) and [PLAN](PLAN.md) first. Rules for the repo are in `CLAUDE.md`.

## Current state

- `main` HEAD when the code was last described here: `6ad4a2d` (merge of PR #31, M7). PR #32 (MCP polish) is merged just before it. Five more PRs (#44 to #48) were opened on top of it in the final run; none is merged as of this writing. See "Open PRs" below.
- **Works end to end, live data:** paste a public Hyperliquid address into `/app` and read spot balances, perp positions and marks (public info API, no keys). Hedge groups with drift, funding and liquidation distance. Snapshot card (funding minus fees). Multi-address watchlist. Explain (OpenRouter if `OPENROUTER_API_KEY` is set, otherwise rule-based text). Intents with the M6 caps verdict, approve and reject. Hedera testnet HCS audit log with HashScan links (topic `0.0.11719294`). ENS names (read-only). Uniswap v3 quote for ETH (read-only). Telegram bot (`/status`, alerts, approve and reject, posted to the same audit log). Read-only MCP (`group_summary`, `explain_group`).
- **Testnet execute (M7):** one approved, M6-allowed intent becomes one IOC order on Hyperliquid **testnet only**, signed by the box's testnet API wallet (option B demo signer). Proven live on Dec 4, 4:28 PM MYT: order 66472463345, HCS `executed` seq 17. Mainnet is blocked in code.
- **Demo versus live:** `/app?demo=1` shows invented figures labelled "Demo data". The landing page and demo mode need no env. Anything labelled "Live" came from the Hyperliquid info API.
- **Not built:** option C (per-intent one-time key approved by a wallet), a wallet signing prompt, x402 settlement (the endpoint returns 402 with an empty `accepts`), Telegram Explain, any mainnet trade. Nothing is deployed yet (PR #45 adds the deploy files; the deploy itself is by hand).
- **Open security items:** see the hardening issue below. PR #33 (server-held approval token, execute rate limit and origin allowlist) is not merged as of this writing.

## What's done (M0 to M12, with merged PRs)

| Milestone | What | PRs |
| --- | --- | --- |
| M0 | Scaffold: Vite, React, TS, Tailwind, shadcn/ui, Playwright | direct commits to main before the PR flow; CI added in #2 |
| M1 | Read-only portfolio console; M1b watchlist; M1c snapshot | #3, #17, #18 |
| M2 | Hedge-group view | #4 |
| M3 | Explain (net-PnL framing, OpenRouter, demo/live labels) and its guard | #7, #12, #14 |
| M4 | Intent and approve, no execution (drafts renamed to intents) | #13, #25 |
| M5 | Telegram bot, double-reply fix, audit wiring | #16, #19, #22 |
| M6 | Caps and allowlist policy | #9 |
| M7 | Execute on Hyperliquid testnet (option B); option C recorded | #31, #6 |
| M8 | Hedera HCS audit log and draft events | #11, #15 |
| M9 | Uniswap quotes (read-only) | #26 |
| M10 | ENS identity (read-only) | #29 |
| M11 | MCP and x402 (read-only demo, unpaid 402), MCP polish | #30, #32 |
| M12 | Landing, design pass, accurate security copy, docs | #5, #8, #10, #20 |
| Infra and polish | Deploy plan, production API server, trust-proxy, console and chart polish | #21, #27, #28, #23, #24 |

## Open PRs (final run, none merged yet)

All five are docs or small UI changes with hosted CI green (`SUCCESS`) at the head SHA shown, and all five runs finished `DONE`: no PARTIAL, so there is no resume point inside any of them. The next step for each is review and merge (merge commit, no squash). Several of them add rows to `AI_ATTRIBUTION.md`, so a merge conflict there is likely; resolve it by keeping every row.

| PR | What it does | Head | CI | Closes |
| --- | --- | --- | --- | --- |
| #44 | This handover doc and the README link to it | `08c3c62` | pass | |
| #45 | Deploy files: systemd units for the API and the bot, nginx site, `deploy/midbook.env.example`, a test that the env template lists every name `server/` reads, copy-paste steps in `docs/DEPLOY.md`. Not run against a real nginx or systemd | `c06ebd2` | pass | part of #35 |
| #46 | Intent card shows the size at the live testnet price (new read-only `GET /api/execute-preview`), labelled, with a labelled demo-price fallback. Execution, caps and signing untouched | `719ae07` | pass | part of #40 |
| #47 | Landing sections: what it is, the loop, safety caps, audit trail | `e9f5349` | pass | #42 |
| #48 | Corrects stale status lines in PLAN, DEMO_SCRIPT and README | `9d38966` | pass | #36 |

Links: [#44](https://github.com/0xJian21/midbook/pull/44), [#45](https://github.com/0xJian21/midbook/pull/45), [#46](https://github.com/0xJian21/midbook/pull/46), [#47](https://github.com/0xJian21/midbook/pull/47), [#48](https://github.com/0xJian21/midbook/pull/48).

Still open in these PRs (from their follow-ups):
- #45: dry-run the steps on the real box (Node and pnpm paths); one env file feeds both services. Not run: nginx, systemd, https redirect and 429 smoke tests.
- #46: only item 1 of #40 is done. The bot supervisor and the other #40 items remain.
- #47: older copy still says "Today Midbook is read-only and holds no keys" (security paragraph and footer) although M7 can execute on testnet. An e2e asserts it; reconcile both.
- #48: Telegram audit wiring is not live-checked.

No PR exists yet for #41 (PR #33 hardening), #34 (demo video), #43 (submission audit), #39 (option C note), #37 (prod test flake) or #38 (Vite config warning). Start from their prompts at the end of this file.

## What's left, in priority order

Each item links to an issue; the number replaces the placeholder. The ready-to-paste prompts are at the end of this file.

1. Finish and merge PR #33: #41
2. Deploy prep (files in PR #45), VPS deploy by hand, smoke test: #35
3. Fixes from the testnet run (preview size is PR #46; dev-only notional field and bot supervisor remain): #40
4. Landing sections (what it is, the loop, safety caps, audit trail): #42, PR #47 awaiting merge
5. Demo video script, recording and upload: #34
6. ETHGlobal submission checklist, due 1:00 AM MYT Dec 7, 2026: #43
7. Pending features (option C, wallet signing, server-side freeze, Telegram Explain, close action, x402): #39
8. Stale status text in docs: #36, PR #48 awaiting merge
9. Flaky tmp dir cleanup in the prod server test: #37
10. Vite config warning about extensionless imports: #38

## How to run, test and deploy

```
pnpm install
pnpm dev                 # Vite dev server, /, /app, /app?demo=1
pnpm dev:testnet         # same, with .env loaded (Hedera operator, testnet demo signer)
pnpm typecheck && pnpm lint
pnpm build               # typecheck + production build
pnpm test:unit           # Vitest
pnpm test                # Vitest, then Playwright
pnpm start               # production server after pnpm build: dist/ plus the API routes
pnpm bot                 # Telegram bot, long polling, one poller only
pnpm mcp                 # stdio MCP server (read-only); pnpm mcp:smoke is the opt-in live check
pnpm hcs:create-topic    # once; skips if a topic id is set
pnpm hcs:post --address 0x… --underlying HYPE --spot <usd> --perp <usd>
pnpm hl:close --coin SOL # one reduce-only IOC on testnet (operator only)
pnpm test:live:m7        # places one real ~$15 testnet order; only with Jian's OK, not in CI
```

CI (`.github/workflows/ci.yml`) runs on PRs and pushes to main: `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `build`, `test`. Reproduce it locally on a fresh clone before every merge:

```
rm -rf /tmp/mbci && git clone -q <repo> /tmp/mbci && cd /tmp/mbci && git checkout -q <branch> \
  && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test
```

`pnpm test` rewrites tracked screenshots in `docs/screenshots`; run `git checkout -- docs/screenshots` afterwards unless you meant to update them.

**Deploy:** plan in [DEPLOY.md](DEPLOY.md): `pnpm build`, run `pnpm start` and `pnpm bot` as separate services behind nginx or Caddy with TLS, `MIDBOOK_TRUST_PROXY=1` behind the proxy, env in a root-owned `EnvironmentFile`. Leave `HL_TESTNET_AGENT_KEY` unset on the public host unless you decide otherwise. After every update run `pnpm install --frozen-lockfile` before restarting (the bot once crash-looped on a missing package after an update without it). Nothing has been deployed yet.

## Env var names (names only; see `.env.example`)

Never put values in the repo, logs or prompts. Never a `VITE_` name for a secret. Server-side only (`server/`, `scripts/`).

- Explain: `OPENROUTER_API_KEY`, `MIDBOOK_LLM_MODEL`, `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`, `MIDBOOK_TRUST_PROXY`
- Production server: `MIDBOOK_SERVER_HOST`, `MIDBOOK_SERVER_PORT`, `MIDBOOK_DIST_DIR`
- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_CHAT_ID`, `TELEGRAM_WATCH_ADDRESSES`, `TELEGRAM_POLL_SECONDS`, `TELEGRAM_DEMO_ALERT`, `TELEGRAM_OFFSET_FILE`, `TELEGRAM_LOCK_FILE`
- Hedera (testnet only): `HEDERA_ACCOUNT_ID`, `HEDERA_PRIVATE_KEY`, `HEDERA_TOPIC_ID`, `MIDBOOK_AUDIT_OFFLINE`
- Ethereum read-only (Uniswap quote, ENS): `MIDBOOK_ETH_RPC_URL`, `MIDBOOK_AGENT_ENS`
- M7 testnet execute: `HL_TESTNET_AGENT_KEY`, `HL_TESTNET_MASTER_ADDRESS`; live spec only: `M7_LIVE_COIN`

## Claude Code workflow notes

- Run headless with `claude -p --model sonnet "<prompt>"`.
- Start Claude runs with secret envs unset (for example `env -u OPENROUTER_API_KEY -u TELEGRAM_BOT_TOKEN -u HEDERA_PRIVATE_KEY -u HL_TESTNET_AGENT_KEY claude -p …`), and never ask it to read `.env`. Prompts say "names only".
- Commit identity is `0xJian21` (check `git config user.name` and `user.email` in each worktree). No `Co-Authored-By` or other trailers.
- Merge commits only: no rebase, no squash, no amend, no force-push. Small focused commits, one logical change each.
- Every AI-written file gets a row in `AI_ATTRIBUTION.md` in the same commit; record new prompts under `docs/prompts/`.
- Work in a git worktree per task, run the fresh-clone CI sequence above before opening a PR, and verify UI changes with Playwright.
- Testnet or mocked only. A mainnet order or any fund movement needs your explicit OK each time.

## Ready-to-paste prompts

One per issue. Each is also in its issue body.

### #41: Finish and merge PR #33: server-held approval token and execute guards

```text
You are in the Midbook repo. Read CLAUDE.md, docs/SPEC.md (security model) and docs/PLAN.md M7 first.
Check out branch m7-hardening (PR #33, head 57af878). Do not push, do not touch main, no trailers, merge commits only.
Task: address interrogate findings 3 (intent-id squatting) and 4 (lost or expired approval token strands the intent) from the report if it is available, otherwise from this description: the first poster of a drafted event for a guessable id gets the single-use approval token, and a duplicate drafted post never re-issues it.
Prefer the smallest fix: make intent ids unguessable (random suffix) and re-issue the token for a duplicate drafted post only when the caller presents the same per-intent secret the first drafted post returned. If that grows past a small diff, instead document both as accepted testnet-only limits in docs/SPEC.md and docs/PLAN.md and stop.
Add one regression test per finding in server/api/audit-route.test.ts. Mocked fetch, generated keys only, never call Hyperliquid, Hedera or any network, never read or print env values.
Update the stale "execute has no origin allowlist or per-IP limit" lines in docs/DEPLOY.md and README.md, add AI_ATTRIBUTION.md rows, then run: pnpm typecheck && pnpm lint && pnpm build && pnpm test. Commit as the configured git user.
```

### #35: Deploy Midbook to the VPS and smoke-test it

```text
You are in the Midbook repo. Read CLAUDE.md, docs/DEPLOY.md and the deploy-prep files (systemd or pm2 unit, nginx config, env template).
Never read, print or set secret values; names only. Never push or touch main; no trailers; merge commits only.
Task: do a dry-run review of the deploy files against docs/DEPLOY.md: unit ExecStart, EnvironmentFile path, absolute TELEGRAM_LOCK_FILE and TELEGRAM_OFFSET_FILE, MIDBOOK_TRUST_PROXY=1, nginx proxy_set_header Host and X-Forwarded-For ($proxy_add_x_forwarded_for), SPA fallback, HL_TESTNET_AGENT_KEY unset. Fix any mismatch with the smallest diff. Then turn the smoke-test checklist in the issue into scripts/smoke-deploy.sh (curl only, takes the site origin as an argument, prints PASS or FAIL per check, never prints env or response bodies beyond status codes). Run shellcheck if available, run pnpm typecheck && pnpm lint && pnpm build && pnpm test, add AI_ATTRIBUTION.md rows.
Do not ssh anywhere; Jian runs the actual deploy by hand.
```

### #40: Fixes from the Dec 4 testnet run (4:28 PM MYT) and the bot runner

```text
You are in the Midbook repo. Read CLAUDE.md, docs/PLAN.md M7 and docs/DEMO_SCRIPT.md. Mocked or testnet only; never place orders, never read or print env values, never push, no trailers, merge commits only.
Task: fix item 1 of the issue. The intent card (src/DraftCard.tsx, src/lib/draft.ts) previews a coin size from the demo or group mark, but the server (server/execute/execute.ts) sizes at the live testnet mid. Make the preview text say the size is approximate and priced at the group's mark, and make the Confirm line and the result show the live numbers the server returns. Keep the diff small; no redesign. Add a unit test for the preview text and extend e2e/execute.spec.ts for the result line. Then fix item 7 in docs/DEPLOY.md (run pnpm install --frozen-lockfile after every update, before restarting the bot) and add presenter notes for items 3, 4 and 6 to docs/DEMO_SCRIPT.md.
Run pnpm typecheck && pnpm lint && pnpm build && pnpm test, add AI_ATTRIBUTION.md rows, commit as the configured user.
```

### #42: Landing page: what Midbook is, the loop, the safety caps, the audit trail

```text
You are in the Midbook repo. Read CLAUDE.md, docs/SPEC.md, src/Landing.tsx and src/lib/policy/.
Task: extend the landing page with four sections, in the existing style and components, no redesign: (1) what Midbook is, (2) the loop: paste an address, Explain, intent, approve, testnet sign, result, (3) safety caps: $500 per order, $2,000 per UTC day, testnet only, human approval each time, mainnet blocked in code, (4) the Hedera HCS audit trail with a HashScan link to topic 0.0.11719294.
Every claim must be literally true of the code today; read the policy module and server/execute before writing the numbers. No quantum-proof or AI-proof claims. Add data-testid per section and Playwright assertions for each, at 1440 and 390 wide with no horizontal overflow.
Verify with Playwright on a free port, save screenshots to a scratch dir outside the repo, stop the server. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test. Add AI_ATTRIBUTION.md rows. Small commits, no trailers, never push.
```

### #34: Record and upload the demo video

```text
You are in the Midbook repo. Read CLAUDE.md, docs/DEMO_SCRIPT.md, docs/PLAN.md and README.md.
Task: rewrite docs/DEMO_SCRIPT.md into a final, timed (about 2:30) narration script that matches what is on main today. Remove the stale "planned, not built" and "in progress, not on main" notes for M9, M10, M11 and Telegram audit wiring after checking each against the code. Add spoken lines per step, the on-screen action, and a "say this, not that" list (testnet and Demo data labels, no mainnet claim, no quantum-proof or AI-proof claim). Never place orders or read env values. Do not claim anything you did not check in the code or tests.
Run pnpm typecheck && pnpm lint && pnpm build && pnpm test, add an AI_ATTRIBUTION.md row, small commit, no trailers, never push.
```

### #43: ETHGlobal Agentic Markets submission checklist (due 1:00 AM MYT, Dec 7, 2026)

```text
You are in the Midbook repo. Read CLAUDE.md, README.md, AI_ATTRIBUTION.md and docs/HANDOVER.md.
Task: audit submission readiness without changing code. (1) List tracked files missing from AI_ATTRIBUTION.md. (2) Grep tracked files for key-shaped strings and for the words quantum-proof and AI-proof used as claims (report file and line, never print a secret value). (3) Check the README links resolve to existing files. (4) Check that each sponsor claim (Hedera HCS, Uniswap quote, ENS, Hyperliquid, MCP/x402) matches code and tests. Write the findings as a short list; fix only broken README links and missing attribution rows, in small commits. Never push, no trailers, never read or print env values.
```

### #39: Pending features, ranked

```text
You are in the Midbook repo. Read CLAUDE.md, docs/SPEC.md (security model), docs/PLAN.md M7 and docs/KEYS.md.
Task: write a design note only (no code) for option C, per-intent one-time key execution on Hyperliquid TESTNET. Cover: the approveAgent typed data the wallet signs and how to show it in words, key generation in the browser or server and why it is never stored, replacement via an unnamed agent and the shortest validUntil, how M6 and the server caps still gate the order, and which tests would prove it with mocks. List what Jian must decide. Append it to docs/PLAN.md under M7 as a short subsection and add an AI_ATTRIBUTION.md row. Do not add dependencies, do not read or print env values, never place orders, never push, no trailers.
```

### #36: Refresh stale status text in docs

```text
You are in the Midbook repo. Read CLAUDE.md. Run git log --merges --format='%h %s' and compare with the status lines in docs/PLAN.md, docs/DEMO_SCRIPT.md and README.md.
Task: correct every stale status line (awaiting review, not yet accepted, planned not built, not on main) that the merged history or code contradicts; keep real caveats such as testnet only, option C not built, x402 settles no payment. Verify each claim in code before editing. Small commits, AI_ATTRIBUTION.md row if a new file is added, no trailers, never push. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test.
```

### #37: Flaky tmp dir cleanup in the prod server test

```text
You are in the Midbook repo. Read CLAUDE.md, server/prod.test.ts and server/static.ts.
Task: find why a full test run once printed an unhandled rejection "ENOENT realpath /tmp/midbook-dist-*" from server/prod.test.ts. Try to reproduce with repeated runs under load. Fix the root cause (ordering of server close and tmp dir removal, or an unawaited request), with no blanket try/catch. Add a regression test only if you can make it fail first. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test. Small commit, no trailers, never push.
```

### #38: Vite config warns about extensionless imports

```text
You are in the Midbook repo. Read CLAUDE.md and vite.config.ts.
Task: remove the Vite warning "unsupported by configLoader: 'native'" (extensionless imports of ./history, ./format and ./hedge reached from the Vite config). Find every import chain the config pulls in, and fix with the smallest change that keeps typecheck, lint, build and tests green. Do not upgrade packages. Small commit, AI_ATTRIBUTION.md row only if you add a file, no trailers, never push.
```
