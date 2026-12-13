# Option C: per-intent one-time key (design note, testnet only)

Design only, no code. Issue #39, item 1. Context: [SPEC.md](SPEC.md) security model, [KEYS.md](KEYS.md). Hyperliquid (HL) details marked "to verify" are from memory of the HL docs and must be checked against them (and one testnet run) before any code.

## What exists today
- `server/hl/signer.ts` is the one place a key is read: the box's `HL_TESTNET_AGENT_KEY` (an already-authorized testnet API wallet) signs the L1 `Agent` message. It is a standing key (option B fallback).
- `server/hl/exchange.ts` builds only `order` and `cancel`, pins the testnet host, refuses mainnet, and signs through a `TypedDataSigner` that takes the L1 domain (`Exchange`, version 1, chainId 1337). Option C reuses this unchanged and swaps the signer.
- `server/execute/execute.ts` already checks the recorded approval, re-runs M6, enforces $500 per order, $2,000 per UTC day and one execution per intent. None of this changes.

## Flow
1. The user states an intent; M6 allows it; the user approves it and presses Execute then Confirm (the existing two steps).
2. The server generates a fresh keypair for this intent and returns only its public address.
3. The browser asks the wallet to sign `approveAgent` for that address (below). The wallet is the master account's own signer.
4. The browser posts the signed `approveAgent` to the HL testnet `/exchange` (directly, or through the server).
5. The server, after the usual checks, signs one L1 order with the fresh key, posts it, writes the `executed` audit event, and drops the key.

## The approveAgent typed data (all "to verify")
- Action: `{ type: "approveAgent", hyperliquidChain: "Testnet", signatureChainId, agentAddress, agentName?, nonce }`.
- EIP-712 domain: name `HyperliquidSignTransaction`, version `1`, chainId = `signatureChainId` (expected 421614, Arbitrum Sepolia, hex `0x66eee`), verifyingContract zero address.
- Primary type `HyperliquidTransaction:ApproveAgent`, fields `hyperliquidChain` string, `agentAddress` address, `agentName` string, `nonce` uint64.
- Show in words before the wallet opens (from the same fields, never free text): "Approve trading key 0xAB..12 on Hyperliquid TESTNET for your account. It can place and cancel orders only; it cannot withdraw or send funds to another address. Midbook will use it for one order (SOL sell, about $15, intent id ...) and then discard it. It stays active until it expires at HH:MM or you approve another key." The text is built from the typed-data object the wallet will sign, so words and bytes cannot drift.

## Key generation and why it is never stored
- Prefer the server (viem `generatePrivateKey`, no new dependency): the server signs the order, so the key never needs to leave it. The browser only ever sees the address. A browser-generated key would have to be sent to the server, which is worse.
- The key lives in a local variable for one request. It is not written to disk, env, audit log, logs, errors, or any response. It is dropped after the one order, and on any failure before it. No retry reuses it: a retry means a new intent step and a new approval.
- A test greps the bundle and the response bodies for it (extend the existing `server/execute/bundle.test.ts` pattern).
- Honest limit: the key exists in server memory for the seconds between approval and order. That is a short-lived key, not a zero-key server.

## Replacement and the shortest validUntil
- Use an unnamed agent (`agentName` omitted or empty): to verify, each new unnamed approval replaces the previous unnamed one, so a stale throwaway key is invalidated by the next move. Named agents would pile up (HL limits how many; to verify).
- HL encodes expiry as a suffix on the agent name (`valid_until <ms timestamp>`, to verify), which conflicts with "unnamed". Open point: whether an expiry-only name still counts as unnamed for replacement.
- Shortest `validUntil`: the minimum HL accepts is unknown (to verify on testnet). Use that minimum, or about 60 seconds if there is none, so the key is dead soon after the one order even if replacement never happens.
- Midbook enforces "one-time" itself (fresh key, one order, never stored). HL does not limit an agent to one order, so until expiry or replacement a leaked key could still trade. This stays in the "does not protect" list in KEYS.md.

## How M6 and the server caps still gate the order
- Nothing in the order path moves. The approval check, M6 re-run, $500 per order (worst-case notional), $2,000 per UTC day (persisted ledger), one execution per intent, testnet pin and the `order`/`cancel`-only builder run before the key signs anything.
- Order of work in the server: checks first, key generation after. A refused intent never causes a wallet prompt for a key that would be used.
- The wallet prompt appears only after the M6 allow and the second Confirm, so a denied or capped intent never asks for a signature.
- The freeze is now enforced on the server (SA-22). Unfreezing still has no stronger proof than the origin guard, and Option C does not change that.

## Why chainId 1337 failed and approveAgent differs
- On 2026-12-04 a spike found that browser wallets reject HL's order typed data. HL's L1 actions are signed over the `Exchange` domain with chainId 1337, which is not a chain the wallet is connected to; wallets require the domain chainId to match the active chain, so they refuse (exact wallet error text: to verify). That is the L1 `Agent` message the server signs in `exchange.ts`.
- `approveAgent` is a user-signed action: HL uses a different domain (`HyperliquidSignTransaction`) whose chainId is the real `signatureChainId` the action carries, so a wallet can be on that chain. The wallet may need to switch to Arbitrum Sepolia (to verify, including how the wallet handles the testnet chain).
- Consequence: the wallet signs only `approveAgent`; every order is signed server-side by the throwaway key, in the 1337 domain, which needs no wallet.

## Mocked tests that would prove it
1. approveAgent builder: given an address and nonce, produces the exact action and typed data (fixed vector, checked against the HL SDK's published signing vector; to verify), always `hyperliquidChain: "Testnet"`; mainnet value refused.
2. Words: the plain-language text is generated from that object; a test changes each field and the text changes.
3. Key hygiene: key generated once per intent; after success and after each injected failure it is not in any response, log, audit event, error, or the bundle; a second execute for the same intent is refused and generates no key.
4. Gate order: with M6 deny, over cap, duplicate intent or missing approval, no key is generated and no wallet request is returned.
5. One order: with a mocked `/exchange`, exactly one `order` is signed by the fresh key and the signer is unusable afterwards.
6. Replacement: two consecutive intents send unnamed approvals with different agent addresses; the expiry is the configured minimum.
7. Playwright (UI part, with a mocked injected wallet): the typed data text is shown before the signature request, and Reject leaves nothing executed.
8. Opt-in live proof, operator only, throwaway testnet wallet, Jian's OK: one approveAgent, one order, flat again.

## Decisions for Jian
1. Approve building option C on testnet now, or keep the option B demo signer? (Item 2, the wallet UI, is required; it is days of work, not hours.)
2. Server-generated key (recommended) or browser-generated?
3. Where the signed `approveAgent` is posted to HL: from the browser, or relayed by the server?
4. Which wallet and chain handling to support (MetaMask only, plus the Arbitrum Sepolia switch)? Any wallet library is a new dependency and needs his OK.
5. validUntil: use HL's minimum, or a fixed value such as 60 seconds? And accept that "unnamed" vs "expiry in the name" is decided after the testnet check.
6. A throwaway testnet master wallet for the live proof, funded by him, and his OK for that exact run.
7. Keep or remove the demo signer once option C works (keeping it means a standing testnet key stays in the env).
8. Same wording in the SPEC and KEYS "not built yet" labels once built; he approves the update.

## Other pending features from issue #39, ranked
1. Real wallet signing prompt (High). Medium-high effort (wallet connect, chain switch, typed-data view), medium risk (wallet quirks, a new dependency). It is the missing half of option C, so it ships with it.
2. Server-side freeze and session identity (Medium). Medium effort, low risk. Depends on the approval-token PR (#33). Closes the last gap in the security model.
3. Telegram Explain and state-intent (Medium). Explain: done (`/explain <address> [UNDERLYING]`, branch `tg-explain`). State-intent from a command: still pending; low-medium effort, low risk (owner-chat check stays).
4. Console close-position action on testnet (Low-Medium). Low effort, low-medium risk: new execute route, one reduce-only IOC under the same caps and mainnet block.
5. Real x402 settlement (Low). Medium effort, medium risk. Needs a payee, facilitator and testnet token, so Jian decides first.
