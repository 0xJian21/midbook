# Submission audit (issue #43)

Audited Dec 5, 2026 against `origin/main` at `9eba672` (PR #57), plus this branch. Window: Dec 4 01:00 MYT (2026-12-03T17:00Z) to Dec 7 01:00 MYT. Submit by 5:00 PM UTC Dec 6.

## Checklist

| # | Item | Result | Evidence |
|---|------|--------|----------|
| 1 | Public repo, default branch `main` | PASS | `0xJian21/midbook` is PUBLIC, default branch `main`. |
| 2 | No `.env` or secret in history | PASS | `.env` was never added in any commit (only `.env.example`); `.gitignore` has `.env` and `.env.*`. A full-history scan for 0x-prefixed 64-hex, `sk-or-`, Telegram bot-token shape, Ed25519 DER prefix, PEM blocks, GitHub and AWS tokens found one hit: `server/hl/exchange.test.ts` (commit `4620f4b`), `PROD_CONNECTION_ID`, a public Hyperliquid SDK test vector (a hash, not a key). gitleaks is not installed; not run. |
| 3 | Built in the window | PASS | First commit: authored 2026-12-03T18:14:51Z (Dec 4 02:14 MYT), committed 19:30:54Z; every commit is after the window start. 538 commits on main (446 non-merge, 46 PR merges). |
| 4 | No dump commits | PASS, one note | Largest non-merge commits by lines changed, lockfile excluded: 803 (`287a003` Snapshot card), 663 (`0ea9712` funding range), 594 (`45a11d8` Vite scaffold), 588 (`c1fdc66` funding maths with tests), 579 (`bb3f910` landing and console routes), 579 (`4ee00ab` MCP and x402), 560 (`dc57cef` execute route), 555 (`e9c8f3d` handler extraction, a move), 536 (`215624b` /slides), 521 (`4620f4b` HL order builder with tests). Each is one feature with its tests. With the lockfile counted, `0fa54bf` (shadcn init, 4838) and `16e690c` (@hashgraph/sdk, 2050) are mostly `pnpm-lock.yaml`. Note: the first 8 commits share one author timestamp (18:14:51Z) and a later batch shares 19:47:33Z; they were made by agents in quick succession, which a judge may notice. |
| 5 | README content and links | TODO (README owned by the docs agent) | What it is, run steps, security model, testnet-only, links to HANDOVER, DEMO_SCRIPT and KEYS are present and resolve. Missing: video link and deployed URL (or a "not deployed, run locally" line). No quantum-proof or AI-proof claim. |
| 6 | AI attribution | PASS after this branch | 5 tracked files had no row by path: `docs/prompts/tg-dedupe.md`, `docs/prompts/tg-audit-interrogate.md`, `server/telegram/{lock,offset,pollLoop}.test.ts`. Backfilled in the "Backfilled rows" section (author per commit history). `alert/button/table.tsx` are covered by a shortened-path row. |
| 7 | No quantum-proof or AI-proof claims | PASS | Only negations (SPEC, KEYS, prompts) and tests that assert the words are absent (`e2e/landing.spec.ts`, `e2e/slides.spec.ts`). Every "mainnet" mention says it is blocked or out of scope, or refers to Ethereum mainnet reads (ENS, Uniswap quote). |
| 8 | Sponsor: Hedera | PASS | `hcs.config.json` holds testnet topic `0.0.11719294`; `server/hcs/` (service, mirror reader, tripwire test); `src/AuditLog.tsx` links HashScan; live messages (sequence 2, 16, 17). |
| 9 | Sponsor: Uniswap | PASS | `server/quote/quote.ts`: one v3 QuoterV2 `eth_call`, ETH (WETH/USDC) only, no swap; `/api/quote` on dev and production (PR #56); unit and e2e tests. |
| 10 | Sponsor: ENS | PASS | `server/ens/ens.ts`: primary name (forward-checked) and avatar; `/api/ens` on dev and production (PR #56); Telegram `/status` shows the name; `MIDBOOK_AGENT_ENS` in console, Telegram `/start` and MCP `serverInfo` (shown as configured, not resolved in MCP). |
| 11 | Sponsor: Hyperliquid | PASS | Public info API reads; testnet exchange only, host pinned, mainnet refused (`server/hl/exchange.ts` and tests); one live testnet order on Dec 4 (PLAN M7). |
| 12 | MCP / x402 | PASS | `POST /api/mcp` and `pnpm mcp` (stdio), read-only `group_summary` and `explain_group`; `GET /api/x402/summary` always 402 with an empty `accepts`. No payment is settled: say so on the form. |
| 13 | Video | TODO (Jian) | Not recorded yet (#34). |
| 14 | Deployed URL | TODO (Jian) | Not deployed (HANDOVER). Deploy files are on main (`deploy/`, `docs/DEPLOY.md`). |
| 15 | Screenshots | TODO (Jian or docs agent) | Retake from the real app at 1440 and 390, no secrets visible. |
| 16 | Team info | TODO (Jian) | Jian Wei, GitHub 0xJian21, solo builder. |
| 17 | Honesty block | TODO (Jian pastes) | Draft below. |
| 18 | Fresh-clone CI | PASS | Fresh clone of the public repo at `9eba672`: install (frozen lockfile), typecheck, lint (0 errors, 5 warnings), build all pass; Vitest 56 files, 1093 tests passed; Playwright 113 passed. Re-run on the final commit and put its hash on the form. |
| 19 | Env templates | PASS after this branch | `MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT` and `MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS` were missing from both templates; the template test missed them because the names are built from a prefix. Both fixed. |

## On the form (Jian)
1. Repo: `https://github.com/0xJian21/midbook`, branch `main`, and the final commit hash after the last merge.
2. Video: the public or unlisted link, checked in a logged-out browser.
3. Hosted URL: the deploy origin, with `/` and `/app?demo=1` checked; if not deployed, say so and point to the README run steps.
4. Team: Jian Wei, GitHub 0xJian21, solo; contact fields as asked.
5. Tracks: claim only Hedera, Uniswap, ENS (and any other track only if it exists in code). Describe each as in rows 8 to 12.
6. Paste the honesty block below into the description.
7. Submit before 5:00 PM UTC on Dec 6 (1:00 AM MYT Dec 7 minus one hour of margin).

## Honesty block (draft to paste)

> **What is live and what is demo.** With a public Hyperliquid address, the console and Telegram bot read live data from the public info API (no keys). `/app?demo=1` and the Telegram demo alert use invented figures, labelled "Demo data" on screen. Lending yield, which the public API does not provide, is shown as "—", not estimated.
>
> **Testnet only.** The one execution path places a single IOC order on Hyperliquid testnet after an approved, cap-checked intent and a second confirm. The exchange host is pinned to testnet and mainnet is refused in code. The Hedera audit log is a testnet HCS topic (0.0.11719294). No mainnet trade, no fund movement.
>
> **Demo signer (option B).** On testnet, a pre-authorized testnet API wallet held in the server env signs in place of the user's wallet, and the UI says so. Option C, a fresh one-time key approved by the user's wallet per move, is designed (docs/OPTION_C.md) but not built.
>
> **Read-only integrations.** Uniswap is a quote only (one v3 QuoterV2 call, ETH only, no swap). ENS is resolve and display only. MCP tools are read-only. The x402 endpoint returns HTTP 402 but settles no payment (no wallet, facilitator or payee).
>
> **Limits.** The approval token stops forged approvals but does not prove a human. The audit log is evidence, not a control. No quantum-resistant or AI-proof claims. AI-written files and prompts are listed in AI_ATTRIBUTION.md.

## Findings for the README, HANDOVER and DEMO_SCRIPT owner
- README: add the video link and the deployed URL (or "not deployed" plus run steps). The "Built and on main" status line does not name the Uniswap quote, ENS or MCP/x402, which are built (they are described further down).
- HANDOVER line 11 lists "Telegram Explain" as not built; PR #55 merged it. Line 90 lists it as pending too.
- HANDOVER line 78 says no PR exists for #39, #37 or #38; PRs #50 and #51 merged them.
- HANDOVER "#47: older copy still says 'Today Midbook is read-only and holds no keys'": the copy is gone and `e2e/landing.spec.ts` now asserts it is absent.
- HANDOVER fresh-clone counts (1048 Vitest, 105 Playwright at `b924594`) are older than today's 1093 and 113.
- CLAUDE.md line 5 still says "Status: Phase 0 (M0 scaffold)" (not in either agent's file list; Jian's call).
