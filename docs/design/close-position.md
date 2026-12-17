# Console close-position action (testnet)

Design only, no code. Issue #39, item 5. Context: [SPEC.md](../SPEC.md) security model, [SECURITY_AUDIT.md](../SECURITY_AUDIT.md) SA-22. Nothing here is built.

## Today

- Closing is operator-only: `pnpm hl:close --coin SOL` (`scripts/hl-testnet-close.ts`) sends one reduce-only IOC on Hyperliquid testnet with the demo signer, under the `/api/execute` order cap (`MAX_ORDER_USD` = 500, `server/execute/ledger.ts:7`).
- That script does not read the freeze (SA-22 residual risk 3) and has no approval step.
- The console has no close action. `/api/execute` only accepts an approved hedge intent (`server/execute/execute.ts:44-94`); a buy there is already reduce-only (`:93-94`).

## The action

A "Close position" button in the console's execute panel (`src/ExecutePanel.tsx`) for one coin of the testnet account:

1. The user asks to close one named coin. The server reads the account's open perp position for that coin from the public info API (never trusts a size from the browser).
2. The console shows a close intent card in words: coin, side, size, worst-case fill price and notional, "reduce-only, testnet, demo signer".
3. The user approves once. The approval is a single-use draft event recorded by this server process, exactly like a hedge intent (same `approvalFor` / ledger path), so a replayed or edited close is refused.
4. The server sends exactly one reduce-only IOC at the testnet mid with the same slippage rule as the script, signed by the demo signer.
5. The reply says filled size and average price, or why nothing happened. Nothing else is stored.

## Guards (all unchanged, reused, not copied)

- Freeze first: `deps.freeze.get().frozen` is checked before any approval, ledger, signer or exchange call, as in `execute.ts:60-62`. A frozen close consumes nothing and is refused with 423 `frozen`.
- Same caps: per-order `MAX_ORDER_USD` and the per-day total (`MAX_DAY_USD` = 2000) go through the same ledger. Open question: does a close count against the day cap? Recommended yes, so the cap bounds all signed notional. A position larger than the order cap is closed in several single-use approvals, not one big order.
- Reduce-only is set by the builder, not the request: the route has no size, side or reduce-only input. A position of zero or the wrong side gives a refusal, never an open.
- Mainnet blocked: the pinned testnet builder refuses anything else (`server/hl/exchange.ts:44-45`, `mainnet_blocked`); the route has no network input.
- Route guards: origin allowlist, per-IP limit, 4 KB body cap and strict body, the same as `/api/execute` and `/api/freeze`.
- Audit: same local audit events as a hedge execute. No keys, no addresses of signers in logs.

## Tests that would prove it (all mocked, no live order)

1. Server unit: frozen gives 423 and nothing is signed, recorded or fetched from `/exchange`.
2. Server unit: no recorded approval, an edited approval and a replayed approval are each refused.
3. Server unit: over the order cap, and over the day cap after earlier fills, are refused with no signature.
4. Server unit: with a mocked info and `/exchange`, exactly one order is sent, `reduceOnly: true`, opposite side to the position, size equal to the position, price within slippage.
5. Server unit: no position in that coin, or a zero size, is refused and sends nothing.
6. Server unit: a non-testnet context is refused with `mainnet_blocked`.
7. Route test: wrong origin, oversized or unknown-field body, and rate limit are refused.
8. Playwright (mocked `/api`): the card shows before any request, Reject sends nothing, Approve sends one request, the frozen state disables the button and shows the frozen message.
9. Opt-in live proof, operator only, with Jian's OK: open then close one small testnet position, flat afterwards. Not in `pnpm test` or CI.

## Decisions for Jian

1. Build it now (it touches the execute path and the console), or keep close operator-only?
2. Close counts against the daily cap: yes (recommended) or no?
3. Position above the order cap: several approvals (recommended) or refuse?
4. Should `pnpm hl:close` also respect the freeze (today it ignores it)? Recommended yes, as a small separate change.
5. Add a "Close all" in the console later, or one coin at a time only (recommended for the first version)?
6. His OK for the live testnet proof and the funded throwaway testnet account it uses.
