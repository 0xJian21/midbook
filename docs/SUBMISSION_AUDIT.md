# Submission audit (issue #43)

Re-run on Dec 5, 2026 (MYT) for v2, against branch `track6-submission` at `5f463a9`: `main` (`7ab2692`) plus PRs #60 to #64 merged in, plus this branch's docs. It supersedes the first audit (PR #58, at `9eba672`). Window: Dec 4 01:00 MYT (2026-12-03T17:00Z) to Dec 7 01:00 MYT. Submit by 5:00 PM UTC Dec 6.

The checks below are read-only one-off scripts (attribution coverage, key-shape scan, relative links). They print file and line only, never a matched value.

## Checklist

| # | Item | Result | Evidence |
|---|------|--------|----------|
| 1 | Public repo, default branch `main` | PASS | `0xJian21/midbook` is public, default branch `main`. The v2 work is on open PRs #60 to #64 and this integration branch; it reaches `main` only when Jian merges (see [HANDOVER.md](HANDOVER.md), merge order). |
| 2 | No `.env` or secret in tracked files or history | PASS | `.env` was never added in any commit; `.gitignore` has `.env` and `.env.*`. A scan of all 487 tracked files for 0x-prefixed 64-hex, PEM `PRIVATE KEY` blocks, `PRIVATE_KEY=<hex>`, `sk-` and `sk-or-` tokens, the Telegram bot-token shape, GitHub and AWS tokens and the Ed25519 DER prefix found one hit: `server/hl/exchange.test.ts:32`, the public Hyperliquid SDK test vector `PROD_CONNECTION_ID` (a hash, not a key). The same scan over the added lines of every commit in history (633 commits, all refs) finds that one value and nothing else. gitleaks is not installed, so it was not run. |
| 3 | Built in the window | PASS | First commit authored 2026-12-03T18:14:51Z (Dec 4 02:14 MYT). 635 commits on this branch (534 non-merge); 85 of them (79 non-merge) are the v2 tracks and this branch, on top of `main`. |
| 4 | No dump commits | PASS, one note | Largest v2 non-merge commits by lines changed (lockfile and PNGs excluded): 1775 (`0727879` landing v2: `landing.css` 462, `Mocks.tsx` 380, `Landing.tsx` 613 changed, `landing.spec.ts` 227), 1223 (`ac5101c` news routes, 383 of them RSS test fixtures), 829 (`fff501b` hedge template), 666 (`90ca3dd` chat page), 592 (`7139513` Polymarket route), 552 (`f751fa4` removes the `/slides` deck, mostly deletions). Each is one feature with its tests. The landing commit is the one a judge may ask about. The PR #58 note on the first eight commits sharing one author timestamp still stands. |
| 5 | README content and links | PASS | v2 README: positioning, Try it (landing, chat, demo, Plugins, Strategies, Portfolio), a real / demo / testnet / preview table, the not-built list, a sponsor table with code and test paths, the security summary, checks with the counts in row 18, and run steps. No `/slides` mention. 20 relative links, 0 broken. The video and hosted URL go on the form, not in the README (the quick-tunnel URL changes). |
| 6 | AI attribution | PASS | Coverage check over 487 tracked files: 0 missing. A file counts as covered when `AI_ATTRIBUTION.md` names its path, a glob or `{a,b}` form of it, or its directory (`design/` has a directory row). No rows were missing, so none were backfilled; this branch adds a "Track 6 Submission" section for its own files. |
| 7 | No quantum-proof or AI-proof claims | PASS | Every hit for "quantum-proof" or "AI-proof" is a negation or an instruction not to claim it: SPEC, KEYS, PLAN, the DEMO_SCRIPT "don't say" list, HANDOVER's audit prompt, this file, `PROMPT.md` and its copy in AI_ATTRIBUTION, the prompts under `docs/prompts/`, and `e2e/landing.spec.ts:109`, which asserts the landing shows neither word. Every "mainnet" mention says it is blocked or out of scope, or refers to Ethereum mainnet reads (ENS, Uniswap quote) or to Polymarket being mainnet-only and therefore a preview. |
| 8 | Sponsor: Hedera | PASS | `hcs.config.json` holds testnet topic `0.0.11719294`; `server/hcs/` (service, mirror reader, SDK client, tripwire test) and `server/api/audit-route.ts`; `src/AuditLog.tsx` and the chat's "View on HashScan" link; the Plugins Test reads the topic. Tests: `server/hcs/*.test.ts`, `server/api/audit-route.test.ts`, `e2e/audit*.spec.ts`, `e2e/chat.spec.ts`. Live messages on HashScan (sequence 2, 15 to 17). Only topic create and audit messages; no HBAR transfer in code. |
| 9 | Sponsor: Uniswap | PASS | `server/quote/quote.ts`: one v3 QuoterV2 `eth_call`, ETH (WETH/USDC 0.05%) only, no swap; `/api/quote` on dev and production; the intent card and the Plugins Test. Tests: `server/quote/quote.test.ts`, `e2e/quote.spec.ts`, `e2e/prod-eth-read.spec.ts`. |
| 10 | Sponsor: ENS | PASS | `server/ens/ens.ts`: primary name (forward-checked) and https avatar; `/api/ens` on dev and production; the Portfolio watchlist, Telegram `/status`, the Plugins Test (vitalik.eth). `MIDBOOK_AGENT_ENS` is shown as configured in MCP `serverInfo`, not resolved there. Tests: `server/ens/ens.test.ts`, `e2e/ens.spec.ts`. |
| 11 | Sponsor: Hyperliquid | PASS | Public info API reads (chat, Portfolio, Telegram, MCP); testnet exchange only, host pinned, mainnet refused (`server/hl/exchange.ts` and tests); the chat and the Strategies perp leg execute through the same `/api/execute`. One live testnet order on Dec 4 (PLAN M7). Tests: `server/hl/*.test.ts`, `server/execute/*.test.ts`, `e2e/execute.spec.ts`, `e2e/chat.spec.ts`, `e2e/prediction-hedge.spec.ts`. |
| 12 | MCP / x402 | PASS | `POST /api/mcp` and `pnpm mcp` (stdio), read-only `group_summary` and `explain_group` (the smoke `tools/list` returned both); `GET /api/x402/summary` always answers 402 with an empty `accepts`. No payment is settled: say so on the form. |
| 13 | Polymarket (not a sponsor claim) | PASS | Read-only: `server/polymarket/gamma.ts` (public Gamma API, no key) and `server/api/polymarket-route.ts` (origin allowlist and its own per-IP limit). Suggestions and the template leg are badged "Preview · not executable" and have no approve or execute control. Tests: `server/polymarket/gamma.test.ts`, `server/api/polymarket-route.test.ts`, `src/lib/signals/*.test.ts`, `e2e/polymarket.spec.ts`, `e2e/prediction-hedge.spec.ts`. |
| 14 | News sources (not a sponsor claim) | PASS | Read-only RSS from four outlets (`server/news/`, `server/api/news-route.ts`); article reads are limited to those hosts. Attached stories are cited in the explanation and the intent's why. Tests: `server/news/*.test.ts`, `server/api/news-route.test.ts`, `src/lib/signals/*.test.ts`, `e2e/news.spec.ts`. |
| 15 | Video | TODO (Jian) | Not recorded yet (#34). Script: [DEMO_SCRIPT.md](DEMO_SCRIPT.md), presented from the landing. |
| 16 | Hosted URL | TODO (Jian) | Quick tunnel from Jian's Mac (see [HANDOVER.md](HANDOVER.md), "Public demo hosting"). Check `/`, `/app?demo=1` and `/app/plugins` on the URL right before submitting. |
| 17 | Screenshots | PASS | v2 screenshots at 1440 and 390 for every track in `docs/screenshots/v2/track1/` to `track5/` (demo data or mocked fills; no secrets visible). |
| 18 | Fresh-clone CI | PASS | Fresh `git clone` of `origin/track6-submission` at `5f463a9` into a temp dir: `pnpm install --frozen-lockfile`, `typecheck`, `lint` (0 errors, 6 warnings), and `build` (one chunk-size warning) all pass; Vitest 75 files, 1419 tests passed; Playwright (`CI=1 PW_PORT=5341`) 138 passed. The later commits on this branch change docs only. Re-run on the final `main` commit and put its hash on the form. |
| 19 | Production smoke (DEPLOY.md step 9) | PASS | `pnpm start` of that clone with `MIDBOOK_SERVER_PORT=3441`, no secrets in env, and `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS=http://127.0.0.1:3441`. Results in the table below. |
| 20 | Env templates | PASS | `.env.example` and `deploy/midbook.env.example` list every name the code reads, including `MIDBOOK_POLYMARKET_RATE_LIMIT`, `MIDBOOK_POLYMARKET_RATE_WINDOW_MS`, `MIDBOOK_NEWS_RATE_LIMIT` and `MIDBOOK_NEWS_RATE_WINDOW_MS` (`server/env-template.test.ts` passes). |
| 21 | Team info | TODO (Jian) | Jian Wei, GitHub 0xJian21, solo builder. |
| 22 | Honesty block | TODO (Jian pastes) | Draft below, updated for v2. |

### Production smoke results (row 19)

| Request | Expected | Got |
| --- | --- | --- |
| `GET /`, `/app`, `/app/plugins`, `/slides` | 200 (SPA; `/slides` redirects to `/` in the client) | 200, 200, 200, 200 |
| `GET /api/nope` | 404 JSON | 404 |
| `GET /api/audit` | 200 | 200 |
| `GET /api/x402/summary` | 402 | 402 |
| `POST /api/explain` `{}`, same origin / evil origin | 400 / 403 | 400 / 403 |
| `POST /api/execute` `{}`, same origin | 503 `not_configured` (no `HL_TESTNET_AGENT_KEY`) | 503 `{"ok":false,"error":"not_configured"}` |
| `GET /api/execute-preview?market=SOL&side=sell&notional=15`, same origin | 200 | 200 |
| `GET /api/quote?underlying=ETH&amount=3`, same origin / evil origin | 200 / 403 | 200 / 403 |
| `GET /api/ens?address=0xd8dA…6045`, same origin | 200 | 200 |
| `GET /api/connectors` | 200 | 200 (Hyperliquid and Hedera live, Telegram and OpenRouter not configured, the rest read-only; no env values in the body) |
| `GET /api/polymarket/trending`, `Sec-Fetch-Site: same-origin` / evil origin | 200 (502 if Gamma is down) / 403 | 200 / 403 |
| `GET /api/news/feed?source=cointelegraph`, `Sec-Fetch-Site: same-origin` / evil origin | 200 (502 if the feed is down) / 403 | 200 / 403 |
| `GET /api/news/article?url=…`, evil origin | 403 | 403 |
| `POST /api/mcp` `tools/list` | the two read-only tools | `group_summary`, `explain_group` |

## On the form (Jian)
1. Repo: `https://github.com/0xJian21/midbook`, branch `main`, and the final commit hash after the last merge.
2. Video: the public or unlisted link, checked in a logged-out browser.
3. Hosted URL: the current quick-tunnel URL, with `/`, `/app?demo=1` and `/app/plugins` checked just before submitting. Say that it runs without secrets (rule-based Explain, no audit posting, no Execute).
4. Team: Jian Wei, GitHub 0xJian21, solo; contact fields as asked.
5. Tracks: claim only Hedera, Uniswap and ENS (and any other track only if it exists in code). Describe each as in rows 8 to 10. Polymarket and news are read-only connectors, not sponsor claims.
6. Paste the honesty block below into the description.
7. Submit before 5:00 PM UTC on Dec 6 (1:00 AM MYT Dec 7 minus one hour of margin).

## Honesty block (draft to paste)

> **What Midbook is.** An agent for your whole on-chain portfolio. Venues are connectors; Hyperliquid is the first, and the only one that executes. Every action is an intent you approve once.
>
> **What is live and what is demo.** With a public Hyperliquid address, the chat, the Portfolio page and the Telegram bot read live data from the public info API (no keys). `/app?demo=1`, the "Try the demo portfolio" chip and the Telegram demo alert use invented figures, labelled "Demo data" on screen. The landing's figures are illustrations. Lending yield, which the public API does not provide, is shown as "—", not estimated.
>
> **Testnet only.** The one execution path places a single IOC order on Hyperliquid testnet after a cap-checked intent, a single-use approval and a second confirm. The exchange host is pinned to testnet and mainnet is refused in code. The Hedera audit log is a testnet HCS topic (0.0.11719294). No mainnet trade, no fund movement.
>
> **Who signs (option B).** On testnet, a pre-authorized testnet API wallet held in the server env signs in place of the user's wallet, and the UI says so. The "single-use approval" is a server-issued token bound to one intent, not a wallet key. Option C, a fresh one-time key approved by the user's wallet per move, is designed (docs/OPTION_C.md) but not built.
>
> **Preview and read-only connectors.** Polymarket is suggestions only: live markets from the public Gamma API, shown as "Preview · not executable"; Midbook never places a Polymarket order. News sources are read-only RSS from four outlets, cited as data. Uniswap is a quote only (one v3 QuoterV2 call, ETH only, no swap). ENS is resolve and display only. MCP tools are read-only. The x402 endpoint returns HTTP 402 but settles no payment (no wallet, facilitator or payee).
>
> **Limits.** The approval token stops forged approvals but does not prove a human. The audit log is evidence, not a control. No quantum-resistant or AI-proof claims. AI-written files and prompts are listed in AI_ATTRIBUTION.md.

## Findings for Jian
- The chat's lock line ("You approve each move with a one-time key."), its approvals answer, the Polymarket "Why preview only?" text, the Plugins "Add a connector" dialog and the Hyperliquid connector note all say "one-time key". In code this is the single-use approval token, and the honesty block above says so. If a judge could read "key" as a wallet key, change the copy to "a single-use approval" (`src/Chat.tsx`, `src/lib/chatRoute.ts`, `src/SuggestionCards.tsx`, `src/Plugins.tsx`, `server/api/connectors-route.ts`). Not changed here: it is product copy, and this branch is docs only. The demo-signer label's "one-time key" is about option C and is correct.
- `CLAUDE.md` line 5 still says "Status: Phase 0 (M0 scaffold)". Jian's call.
- v2 is not on `main` yet. Merge before recording and submitting (HANDOVER, merge order), then re-run row 18 on the merge commit.

## v3 addendum (Dec 5, 2026, evening MYT)

Re-checked on branch `v3-trackE-cleanup` (v3 Tracks A to E, PRs #66 to #70, on top of `main` with v2 merged). Not yet re-run on a fresh clone of the final `main`: do that after the merge (row 18), and put that hash on the form.

| Item | Result | Evidence |
| --- | --- | --- |
| Checks | PASS | typecheck, lint (0 errors), Vitest 1458 passed, `pnpm build`, Playwright 152 passed (all external calls mocked). CI green on #66 to #69. |
| Production smoke | PASS | `pnpm start` with no secrets: `/`, `/app`, `/app/portfolio`, `/app/prediction`, `/app/plugins` 200; `GET /api/ens?name=vitalik.eth` same-origin 200 with the address, another origin 403; `POST /api/execute` 503 `not_configured`; `/api/x402/summary` 402. |
| New surface | PASS, read-only | Wallet sign-in signs a nonce only (raw EIP-1193 `personal_sign`, verified in the browser with viem's `recoverMessageAddress`); no wallet client, no `signTypedData` in the bundle (guard test). ENS name resolution (`/api/ens?name=`) is one mainnet `eth_call` path, same guard and RPC as the address lookup. The link map, cluster and permissions live in localStorage per wallet. The landing's hedge section uses fixed example data and fetches nothing. |
| Copy | FIXED | The "one-time key" wording from the findings below now reads "single-use approval" everywhere it meant the approval token (Track B, and the prediction perp-leg note in Track E). The remaining "one-time key" mentions describe option C, which is correct. `CLAUDE.md` status no longer says Phase 0. |
| AI attribution | PASS | Every v3 file has its row in `AI_ATTRIBUTION.md`, added in the same commit. |
| Known limits to say on the form | | A **Long** perp leg on the prediction page is chart-only (the testnet route opens shorts only). Lending, prediction and wallet balances show as "soon" on Portfolio: only Hyperliquid has a connector. Wallet sign-in is not a trade signature; option C is still not built. |
