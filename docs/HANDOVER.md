# Midbook handover

This is for Jian, carrying the work on after the hackathon build run. Everything here comes from the repo at the commit below. Read [SPEC](SPEC.md) (the security model) and [PLAN](PLAN.md) first. The repo rules are in `CLAUDE.md`.

## v3 state (Dec 5, 2026, evening MYT)

v2 (#60 to #65) is merged on `main`. v3 ([HANDOVER_V3.md](HANDOVER_V3.md)) is on five stacked PRs, none merged. Merge them in this order, each one after the one before it, retargeting the next PR to `main` as you go (merge commits only):

| PR | Branch | Track | Base |
| --- | --- | --- | --- |
| #66 | `v3-trackB-shell` | B: app shell (collapsible sidebar, wallet sign-in, News · Polymarket panel, Plugins and Strategies as modals, Settings → Permissions, interactive mascot) | `main` |
| #67 | `v3-trackC-portfolio` | C: Portfolio v2 (filters, wallet cluster with ENS names, link map, Analyse portfolio) | #66 |
| #68 | `v3-trackD-prediction` | D: Hedge in prediction market page (BTC-first market view) | #67 |
| #69 | `v3-trackA-landing` | A: landing polish (header, hero, integrations strip, animations, News section, hedge section, footer) | #68 |
| #70 | `v3-trackE-cleanup` | E: this docs cleanup | #69 |

Merging #70 alone into `main` brings all five in (it contains every commit of #66 to #69); then close the others as merged through it.

**Open decisions for Jian:** the ~$15 SOL testnet order for the video (step 8b, needs your OK), a stable URL (a named Cloudflare tunnel instead of the quick tunnels), whether a **Long** perp leg should become executable (today the testnet route opens shorts only; it would change `server/execute/`), and what to cut if time runs short.

Checks on the Track A branch (all of v3 but these docs): typecheck, lint (0 errors), Vitest 1458 passed, Playwright 152 passed; CI green on each PR. Production smoke of this branch without secrets: `/`, `/app`, `/app/portfolio`, `/app/prediction` and `/app/plugins` answer 200; the new `GET /api/ens?name=` resolves same-origin and refuses another origin (403); `/api/execute` answers `not_configured`; x402 answers 402.

## Current state before v3 (Dec 5, 2026, MYT)

- **`main` HEAD:** `7ab2692` (merge of #59, final docs). Everything in v2 is still on open PRs.
- **Open v2 PRs ([HANDOVER_V2.md](HANDOVER_V2.md)):** #60 Track 2, chat-first console, chat history sidebar and Plugins (base `main`); #61 Track 1, landing v2 that doubles as the presentation, `/slides` deleted and redirected to `/`; #62 Track 4, Polymarket trends as preview-only suggestions; #63 Track 3, attach news sources; #64 Track 5, perp + prediction-market hedge template. #61 to #64 are based on `track2-console`, not `main`.
- **Integration branch `track6-submission` (Track 6):** merges #60 to #64 with their conflicts resolved, plus this cleanup: README, DEMO_SCRIPT, this file, the re-run [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md), the DEPLOY smoke checks, and status notes in PLAN and SPEC. Pushed, no PR opened.
- **Fresh-clone CI at `5f463a9`** (the integration branch before its docs commits): install, typecheck, lint (0 errors, 6 warnings) and build pass; Vitest 1419 tests in 75 files, Playwright 138. The production smoke checks pass, including the new routes. Details in [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md). Re-run on the final `main` commit before submitting.

### Merge order

Either way ends with the same tree on `main`:

1. **Track by track:** merge #60 into `main` first. Then retarget #61, #62, #63 and #64 to `main` (on GitHub, "Edit" the base branch) and merge them one at a time. #62 to #64 touch the same chat, store and connector files, so expect conflicts after the first of them; `track6-submission` shows how each was resolved.
2. **All at once:** open a PR from `track6-submission` to `main` and merge it alone. It contains every commit of #60 to #64 with the conflicts already resolved, plus the Track 6 docs. Then close #60 to #64 as merged through it.

Merge commits only, no squash or rebase, so the commit history stays as built.

### What is live (with the v2 PRs merged)

- **The landing (`/`) is the presentation.** Hero plus six sections (`#connect`, `#ask`, `#approve`, `#signals`, `#hedge`, `#trust`); PageDown, Space and the arrow keys step through them. Its figures are illustrations. `/slides` redirects to `/`.
- **The console is a chat (`/app`).** Paste a public Hyperliquid address or ask for the demo portfolio: tool cards ("What I checked"), the headline, Explain, the fix as an intent at the live testnet price (`/api/execute-preview`) with the M6 verdict, Approve or Adjust, and the result panel. Chats persist in localStorage, with rename and delete in the sidebar. `/app?demo=1` and `/app?address=0x…` start a chat. Portfolio (`/app/portfolio`) keeps the table view: watchlist, snapshot, hedge groups, audit log.
- **Testnet execute (M7):** an approved, M6-allowed intent becomes one IOC order on Hyperliquid **testnet only**, from the chat or from the Strategies perp leg. The box's testnet API wallet signs it (the option B demo signer). Proven live on Dec 4 at 4:28 PM MYT: order 66472463345, HCS seq 15 (intent), 16 (approved), 17 (executed). After a fill the chat links the audit row on HashScan. Mainnet is blocked in code.
- **Signals (read-only):** Polymarket trends from the public Gamma API, matched against the read positions and shown as suggestion cards badged "Preview · not executable" (Track 4). News: attach a CoinDesk, The Block, Decrypt or Cointelegraph story from its RSS feed or by URL; Explain and the intent's "why" cite it (Track 3).
- **Strategies:** the basis hedge, and the perp + prediction-market hedge template with a payoff chart. Its perp leg is a normal intent (approve, testnet execute); the Polymarket leg is preview only (Track 5).
- **Plugins:** every connector with the status this server supports (`GET /api/connectors`, from env presence only) and a Test button that makes a live call. Telegram and OpenRouter show configuration only. "Add connector" lists what is planned; nothing can be added from the UI.
- **Unchanged from v1:** the Hedera testnet HCS audit log (topic `0.0.11719294`), ENS names and the Uniswap v3 ETH quote (read-only), the Telegram bot (`/status`, `/explain`, alerts, approve and reject), read-only MCP (`group_summary`, `explain_group`) and the unpaid x402 402.
- **Not built:** option C (a per-intent one-time key approved by a wallet), a wallet signing prompt, any Polymarket order, x402 settlement, a close-position action in the console (`pnpm hl:close` is the CLI path), stating an intent from Telegram, adding a connector from the UI, and any mainnet trade.

### Public demo hosting

- The public demo runs from Jian's Mac: `pnpm start` on `127.0.0.1:3300` from a detached worktree, behind a Cloudflare quick tunnel. The `trycloudflare.com` URL changes whenever the tunnel restarts. The current URL is in `/Users/jianwei/dev/midbook-wt/run/url.txt` on that Mac, and `redeploy.sh` in the same folder fetches `origin/main`, installs, builds and restarts. Put the current URL in the submission form, and check it again just before submitting.
- It serves `main`, so it shows v1 until the v2 PRs are merged and `redeploy.sh` runs. A second preview of `track6-submission` runs on `127.0.0.1:3302` behind its own quick tunnel (`preview-redeploy.sh`, URL in `preview-url.txt`).
- After a tunnel restart, write the new URL to `url.txt` and redeploy, so `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` matches. On Dec 5 the main tunnel once died with "Tunnel not found" while the server kept running; restarting `cloudflared` fixed it.
- It runs with no `.env`. So: no Hedera posting (the audit GET still works from the public mirror, but an approval is not recorded and Execute is never offered); no LLM (Explain is rule-based); `/api/execute` answers `not_configured`. The Uniswap quote, ENS, Polymarket and news work, because they are keyless.
- The VPS was not used (Jian said not to, for now). The plan for it is in [DEPLOY.md](DEPLOY.md), with the files in `deploy/`.
- Live testnet execute and Hedera posting need `pnpm dev:testnet` with Jian's local `.env`, on his own machine.

## What's left, in priority order

1. **Merge v2** (see "Merge order" above), redeploy the hosted demo, and re-run the fresh-clone CI on the merge commit.
2. **Record and upload the demo video (#34).** The script is [DEMO_SCRIPT.md](DEMO_SCRIPT.md): about 2:55, presented from the landing, then the live console. Recording and upload are Jian's.
3. **The ETHGlobal submission form (#43)**, due 1:00 AM MYT, Dec 7, 2026: the repo link and final commit, the video link, the hosted demo URL (see above), the sponsor tracks (Hedera, Uniswap, ENS), and the AI attribution ([AI_ATTRIBUTION.md](../AI_ATTRIBUTION.md)). The form checklist and the v2 honesty block to paste are in [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md).
4. **#36 (stale status text):** done for v2 on this branch (README, DEMO_SCRIPT, HANDOVER, PLAN, SPEC). Close it once v2 merges.
5. **#39 (pending features):** option C and the rest of the ranked list in [OPTION_C.md](OPTION_C.md). Post-hackathon.

### Decisions for Jian

- **Merge path:** track by track (#60, then #61 to #64 retargeted to `main`) or `track6-submission` alone?
- **Live testnet execute in the video (step 8b):** one real ~$15 SOL order on testnet (needs your OK for that run, and `pnpm hl:close --coin SOL` afterwards), or show only the Dec 4 run (audit seq 15 to 17)?
- **"One-time key" copy:** the chat lock line, the approvals answer, the Polymarket "Why preview only?" text, the Plugins "Add a connector" dialog and the Hyperliquid connector note say "one-time key" for what is, in code, the single-use approval token. Keep, or change to "single-use approval" before recording? See [SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md), "Findings for Jian".
- **Hosted demo:** keep the quick tunnel (the URL changes on restart) or move to a named tunnel or the VPS before judging? Keep it secret-free (recommended: no Hedera operator, no `HL_TESTNET_AGENT_KEY`), or give it the Hedera operator so judges can post events (25 posts per process, testnet only)?
- **`CLAUDE.md` status line:** it still says "Status: Phase 0 (M0 scaffold)".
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
| M12 | Landing, `/slides` deck (removed in v2), design pass, accurate security copy, docs, handover | #5, #8, #10, #20, #44, #47, #48, #54, #58, #59 |
| Infra and polish | Deploy plan and files, production API server, trust-proxy, console and chart polish, test and config fixes, `PW_PORT` | #21, #27, #28, #23, #24, #45, #51, #57, #49 |

### v2 (open, not merged yet)

| Track | What | PR |
| --- | --- | --- |
| 2 | Chat-first console, chat history sidebar, Plugins with live Tests and `GET /api/connectors` | #60 |
| 1 | Landing v2 (orbit hero, six sections, keyboard presenter); `/slides` deleted and redirected | #61 |
| 4 | Polymarket trends as preview-only suggestions, `GET /api/polymarket/trending` | #62 |
| 3 | Attach news sources, cited in Explain and the intent's why; `GET /api/news/feed`, `GET /api/news/article` | #63 |
| 5 | Perp + prediction-market hedge template on Strategies | #64 |
| 6 | Integration of #60 to #64, docs and submission audit (branch `track6-submission`) | no PR yet |

## How to run, test and deploy

```
pnpm install
pnpm dev                 # Vite dev server: / (landing), /app (chat), /app?demo=1; /slides redirects to /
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

API routes on both the Vite dev server and `pnpm start` (names only; guards in the README): `POST /api/explain`, `GET`/`POST /api/audit`, `POST /api/execute`, `GET /api/execute-preview`, `GET /api/quote`, `GET /api/ens`, `GET /api/polymarket/trending`, `GET /api/news/feed`, `GET /api/news/article`, `POST /api/mcp`, `GET /api/x402/summary`, `GET /api/connectors`. `GET /api/connectors` reads env **presence** only and never returns a value.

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

#34 has no prompt: the script is done and the recording is Jian's. The #43 audit was re-run for v2 on `track6-submission` ([SUBMISSION_AUDIT.md](SUBMISSION_AUDIT.md)); the prompt below is kept for a final re-run on `main`.

### #43: ETHGlobal Agentic Markets submission checklist (due 1:00 AM MYT, Dec 7, 2026)

```text
You are in the Midbook repo. Read CLAUDE.md, README.md, AI_ATTRIBUTION.md and docs/HANDOVER.md.
Task: audit submission readiness without changing code. (1) List tracked files missing from AI_ATTRIBUTION.md. (2) Grep tracked files for key-shaped strings and for the words quantum-proof and AI-proof used as claims (report file and line, never print a secret value). (3) Check that the README and HANDOVER links resolve to existing files. (4) Check that each sponsor and connector claim (Hedera HCS, Uniswap quote, ENS, Hyperliquid, MCP/x402, Polymarket preview, news RSS) matches code and tests. Write the findings as a short list; fix only broken links and missing attribution rows, in small commits. Never push to main, no trailers, never read or print env values.
```

### #39: Pending features (option C first)

```text
You are in the Midbook repo. Read CLAUDE.md, docs/SPEC.md (security model), docs/PLAN.md M7, docs/KEYS.md and docs/OPTION_C.md.
Only start once Jian has answered the "Decisions for Jian" list in docs/OPTION_C.md. Task: build option C on Hyperliquid TESTNET as designed there: server-generated per-intent key, a wallet-signed approveAgent shown in words first, one M6-gated order, the key never stored. Start with the mocked tests listed in OPTION_C.md. Any new dependency (a wallet library) needs Jian's OK first. Never read or print env values, never place orders without Jian's OK for that run, never push to main, no trailers, merge commits only. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test, and add AI_ATTRIBUTION.md rows.
```

### #36: Refresh stale status text in docs

```text
You are in the Midbook repo. Read CLAUDE.md. Run git log --merges --format='%h %s' and compare with the status lines in docs/PLAN.md, docs/SPEC.md, docs/KEYS.md, docs/DEMO_SCRIPT.md, README.md and the landing (src/Landing.tsx, src/landing/).
Task: correct every stale status line (awaiting review, not yet run, planned not built, dev server only) that the merged history or code contradicts; keep real caveats such as testnet only, option C not built, x402 settles no payment. Verify each claim in code before editing. Small commits, AI_ATTRIBUTION.md rows, no trailers, never push to main. Run pnpm typecheck && pnpm lint && pnpm build && pnpm test.
```
