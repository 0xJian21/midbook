You are implementing Midbook M9 (Uniswap quotes, read-only) in the git worktree at /workspace/midbook-m9, branch `m9-uniswap` (from origin/main, 449fb4c, which already includes the intents rename #25). Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on main, never rebase or force-push, never set or use any API key or token, never read, print or echo any secret value. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/m9-uniswap.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, README.md, .env.example, and the intent card (`src/DraftCard.tsx`, `src/lib/draft.ts`) first. Follow the attribution rules. Subtract before adding. Build only M9 as PLAN and SPEC define it. Do not start M10 ENS, M7 execution, swaps, or unrelated refactors. Keep user-visible wording as "intent" (not "drafted move"). No quantum-proof or AI-proof claims. Iris owns design: no card redesign; add a small, clearly labelled quote block on the existing intent card.

## Exact scope (PLAN + SPEC)

PLAN M9: "Quotes for spot leg and rebalancing in intent plans. Quote-only." Acceptance: "an intent includes a live quote with source and timestamp."

SPEC: Uniswap "quotes for the spot leg and for rebalancing (e.g. buying or selling the spot side of a group), shown in intent plans. Quote-only until Jian approves any swap."

Show the quote on the intent card as an "onchain hedge alternative / spot price check" (that phrase, or a tight equivalent). It is a price check, not an offer to swap.

## Hard constraints

- Read-only. No swaps, no signing, no wallet connect, no token approvals, no private keys, no seed phrases, no WalletConnect, no wagmi connectors.
- No new API keys or paid services. Never set or read a Uniswap, Alchemy, Infura, or similar key. Do not add any `VITE_` secret.
- Prefer an on-chain Uniswap v3 QuoterV2 call (`eth_call` / viem `readContract`) as the quote source. A keyless public Ethereum HTTP RPC is only the transport for that call, not a substitute pricing API. If the only workable path needs an API key or account, STOP, commit nothing further, and print what it would need. Do not add a key.
- If a public RPC blocks browser CORS, do the `eth_call` in Vite dev-server middleware (same pattern as `/api/explain` and `/api/audit`): never import `server/` from `src/`. Document that the quote route is dev-server (and preview, if you mount it there) only, like the other APIs. Optional env name only in `.env.example` (e.g. `MIDBOOK_ETH_RPC_URL`), never a value, never a `VITE_` name, with a keyless default in code.
- Handle RPC / quote failure gracefully on the card: a short plain-language failure, the rest of the intent card still works. Never fake a number.
- Clearly label source (Uniswap v3 QuoterV2), chain (Ethereum), and a timestamp on every successful quote.
- Only quote underlyings you can actually map to a known Uniswap v3 pool (e.g. ETH via WETH/USDC). If the intent's underlying has no configured pool (SOL, HYPE, …), say so plainly; do not invent a price.
- Unit and Playwright tests must mock the RPC / quote endpoint. No live network in `pnpm test` or Playwright. Playwright: `MIDBOOK_AUDIT_OFFLINE=1` stays as today.
- Add one opt-in live smoke script (e.g. `pnpm quote:smoke` or `scripts/quote-smoke.ts`) that performs one real QuoterV2 `eth_call` for a known pair (document the pair, amount, source, chain). It must not run as part of CI or `pnpm test`. Do not call it from tests. The reviewer will run it once.
- You do not need to write the reviewer screenshot files under `/workspace`.

## Docs

Update PLAN M9 with a short status line for what landed (quote-only, where it shows, keyless QuoterV2, dev-server route if any). One SPEC sentence only if it would otherwise be wrong; prefer leaving SPEC's Uniswap line as is if it still matches. Mention the smoke script and the optional RPC env name (names only) in README or `.env.example`. Do not rewrite PLAN or SPEC beyond that.

## Tests and finish

- Unit tests for quote parsing / labelling / the no-pool case / failure mapping, with the RPC mocked.
- Playwright on `/app?demo=1` (and/or a live fixture if easier): the intent card shows the quote block (source, chain, timestamp) when the mocked quote succeeds, and a graceful message when it fails. Existing intent / audit / layout tests stay green. If Playwright rewrites `docs/screenshots/*.png` as a side effect of saving M4 cards, leave the updated shots only when the intent card copy changed; do not churn them otherwise.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and Playwright (`e2e/draft.spec.ts` plus any new quote spec at minimum; `pnpm test` if time allows).
- Record new or substantially edited files in the Files table of `AI_ATTRIBUTION.md` in the same commit as the file when you can. Do not put file rows in the Prompts used section.

Print a finish report: commits (SHA + subject) from the already-committed prompt onward; how the quote is fetched (contract, chain, RPC transport, whether a dev-server route exists); how it appears on the intent card; how missing pools and RPC failure look; the smoke script command and the exact pair/amount it quotes; unit and Playwright counts; anything you refused because it needed a key.
