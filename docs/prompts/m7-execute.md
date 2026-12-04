# M7: execute one approved intent on Hyperliquid TESTNET

Authorization (Jian, Dec 4 3:31 PM MYT): build M7 on Hyperliquid testnet only, with the M6 caps, and an interrogate review before merge. Any mainnet order needs his separate OK, so mainnet is hard-blocked in code. Work in poteto-mode: minimal, demo-grade, no speculative abstractions.

Read first: docs/SPEC.md (option C), docs/PLAN.md (M7), CLAUDE.md, and the spike at /workspace/m7-spike (FINDINGS.md, src/builders.ts, src/oneshot.ts, src/surface.test.ts). The spike proved the L1 phantom-agent signing shape against the official production vector and placed and cancelled one real testnet order with the authorized testnet API wallet.

## Signer reality (important)

The box has only an already-authorized testnet API wallet key (`HL_TESTNET_AGENT_KEY`) for the account `HL_TESTNET_MASTER_ADDRESS`. There is no master private key, so a server-side approveAgent for a fresh one-time key cannot be signed here. Build PLAN's fallback, option B, for the demo signer: the box testnet API wallet signs the single M6-gated order. Label it in the UI and docs exactly as: "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." Do not build approveAgent or one-time key code paths. Keep the signer behind one small function so option C can replace it later.

You never see key values. Your env has none of them. Tests use keys generated at test time (viem `generatePrivateKey`). Never read .env files, never print env.

## Flow

An intent that M6 allowed and the user approved shows an "Execute on testnet" button with the demo-signer label. The user clicks it, then confirms in a second step (Confirm or Cancel). The browser POSTs the intent's exact M6-checked JSON args plus its approved eventId to `POST /api/execute` (Vite dev middleware, same guards as POST /api/audit: same-origin Origin, JSON, at most 4 KB, fixed error codes only). The server then:

1. Verifies the intent was approved: this server process must have recorded an `approved` draft_event for that intent through the existing audit path (AuditService remembers eventIds), with fields identical to the submitted args (underlying, market, side, notional, scope). Any mismatch, a missing approval, or any `denied` record for that intent is refused. An intent that M6 denied must never execute by any path.
2. Re-runs the M6 policy (src/lib/policy) server-side on the exact args. Refuse on deny. Also enforce in the execute module itself: at most $500 per order (on worst-case notional = size x limit price) and at most $2,000 per UTC day across all executions, persisted server-side in a gitignored JSON file (e.g. `.midbook/m7-daily.json`) that survives restarts. Refuse duplicates (the same intent executes at most once, also persisted).
3. Builds exactly one action. Only `order` and `cancel` action types can be built; the builder and the signer reject any other type (transfers, withdraw, usdSend, spotSend, usdClassTransfer, vault actions, approveAgent, etc.) with a test per category. Order: perp, IOC limit, marketable: limit price = current mid from testnet `/info` allMids +/- 1% slippage, rounded to HL price rules (5 significant figures, max decimals 6 - szDecimals); size = notional / limit price rounded DOWN to szDecimals from testnet `meta`; refuse if size rounds to 0 or if worst-case notional exceeds the approved notional or the cap. No vaultAddress, no expiresAfter.
4. Mainnet hard-block: pin `https://api.hyperliquid-testnet.xyz` as a module constant (not env-overridable, no parameter). `assertTestnetSigningContext` (port from the spike) runs right before every signature and every POST: the exchange URL must equal the pinned testnet literal and the phantom-agent source must be `'b'`; the EIP-712 domain chainId must be 1337 with name Exchange. Tests prove a mainnet URL (`https://api.hyperliquid.xyz`), source `'a'`, or a wrong domain is refused, and that the official production connectionId vector from FINDINGS.md still matches.
5. Signs with the demo signer and POSTs to testnet `/exchange`. Returns to the browser only: status (filled / resting / error), order id, filled size, average price, and a fixed error code. Never return, log, print or put in errors any key, signature, or address. Read the key from `process.env` only inside the server signer at call time; it must never reach the browser bundle (add a test that greps the built `dist/` for `HL_TESTNET_` and for the env read, or equivalent).
6. Posts one audit event through the existing AuditService path (reuse it, do not add a second HCS client): a new event type or draft kind `executed` with closed fields only (intent id, underlying, market, side, notional, HL order id, fill status, scope `testnet`), no addresses or free text. Old events must still parse and render. Show it in the audit panel with a human label like "Executed on testnet: SOL buy $15, order 123 filled" (use the shared label function from the intents rename).

The UI shows the result in the intent card (order id, filled size at average price, or the refusal reason in human words).

## Live-proof support (the operator runs these, not you)

- The live proof should place a ~$15-20 marketable IOC on SOL or ETH testnet perp through the real app flow. If the UI cannot currently produce an intent that small, add the smallest dev-only way to state one (for example a notional input on the intent, still M6-checked) rather than a back door. It must still pass M6, approval and the server re-check.
- `scripts/hl-testnet-close.ts`: places exactly one reduce-only IOC that closes the account's whole open position in one named coin, through the same pinned-testnet signer, builder and $500 cap; prints only order id, status, filled size and average price. No addresses.
- `e2e/live/m7-live.spec.ts` (excluded from `pnpm test` and CI): drives the real dev server through state intent -> approve -> Execute -> Confirm, waits for the result and the audit row, and saves screenshots to `/workspace/midbook-m7-1440.png` and `/workspace/midbook-m7-390.png`. Add a `pnpm` script for it. It must not print key values.

## Tests

Vitest for the builder, signer guards, caps, daily persistence, duplicate refusal, approval match/mismatch, denied intent, wrong action types, error sanitizing (no key or signature in any thrown message or response). Playwright (mocked `/api/execute` and `/api/audit`, never live) for the Execute -> Confirm UI, a refusal, and the executed audit row at 1440 and 390 px.

## Docs

Update README (security model: what executes, testnet only, demo signer label), docs/SPEC.md and docs/PLAN.md M7 status (built as option B fallback for the demo signer; option C pending a wallet signature; the API server note: signing runs in the Vite dev middleware only until the production API server PR lands), docs/KEYS.md (which env the server reads, that it never leaves the server), docs/DEMO_SCRIPT.md (an execute step), .env.example (names only). Add AI_ATTRIBUTION rows for every new or changed file (Author: Claude Code).

## Rules

Small commits as 0xJian21 <75770793+0xJian21@users.noreply.github.com>, no trailers. Never push, never touch main, never rebase or force-push, never place a live order, never call testnet `/exchange` (tests mock fetch). Run `pnpm typecheck && pnpm lint && pnpm build && pnpm test` and make it green. Finish with a report: files, commits, test counts, and anything you could not do.
