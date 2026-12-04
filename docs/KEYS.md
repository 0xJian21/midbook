# Keys and secrets

What Midbook does with keys today, what M7 does on testnet, and what that does and does not protect. The security model itself is in [SPEC.md](SPEC.md).

## Today (Phase 1, read-only by default)
- On mainnet Midbook holds no Hyperliquid key and no trade key; the read side uses the public info API only. Approving an intent records a decision and sends nothing to the exchange. Only the M7 "Execute on testnet" step, after a second Confirm, sends anything, and only to Hyperliquid testnet (below).
- Secrets are read only from server-side env (`server/`, `scripts/`). They are never given a `VITE_` name, never imported from `src/`, never committed, and never printed. [.env.example](../.env.example) lists names only.
- Server-side secrets in use:
  - `OPENROUTER_API_KEY`: Explain. Without it, Explain returns the rule-based text.
  - `TELEGRAM_BOT_TOKEN` and `TELEGRAM_OWNER_CHAT_ID`: the bot. Only the owner chat is accepted.
  - `HEDERA_ACCOUNT_ID` and `HEDERA_PRIVATE_KEY`: the Hedera operator. Needed only to create the audit topic and post audit messages.
  - `HL_TESTNET_AGENT_KEY`: M7 demo signer, an already-authorized Hyperliquid **testnet** API wallet. Read from the server process env inside `server/hl/signer.ts` at signing time only (start the dev server with `pnpm dev:testnet` so `.env` is loaded; `pnpm start` reads its own process env). Leave it unset on the production deploy unless Jian decides otherwise; `/api/execute` then answers `not_configured`. It never leaves the server: not in the browser bundle (a test builds the bundle and greps it for `HL_TESTNET_` and `process.env`), not in a response, a log, an error or the audit log.
  - `HL_TESTNET_MASTER_ADDRESS`: the testnet account the API wallet trades for. Read only by `pnpm hl:close` to find the open position; never printed.
- Hedera is testnet only. The only transactions are one topic create and audit messages. Midbook never transfers HBAR.

## M7 on testnet (built, option B fallback)
- Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet.
- That API wallet is a standing testnet trade key held in the server env. It is the honest gap of the demo: on testnet, every order it signs is gated by the recorded approval, M6, the $500 / $2,000 caps and one execution per intent, and it can only be asked to sign `order` or `cancel`.
- The exchange host is pinned to `https://api.hyperliquid-testnet.xyz`; a mainnet URL, phantom-agent source `a` or a non-`Exchange`/1337 signing domain is refused before signing and before posting. `/api/execute` runs on both the Vite dev server and the production server (`pnpm start`), through the same route module (`server/api/execute-route.ts`); without `HL_TESTNET_AGENT_KEY` it answers `not_configured`. The production deploy leaves `HL_TESTNET_AGENT_KEY` unset unless Jian decides otherwise.

## M7 plan (option C, not built)
- There is no standing trade key and no standing Hyperliquid agent wallet.
- After the user confirms an intent and M6 (caps and allowlist) allows it, the user signs a readable `approveAgent` for a fresh, trade-only key for that move. Midbook uses it for exactly one order.
- The one-time key is generated per move, used once, and never printed or stored.
- Only order and cancel actions are built. That limit is in Midbook's action builder, not a Hyperliquid restriction.

## What this protects
- In the option C design, no standing trade key means there is no long-lived key for Midbook to leak or misuse between moves. The testnet demo signer is a standing testnet key (see above).
- An agent key cannot withdraw or send funds to another address.
- M6 caps ($500 per order, $2,000 per day) and the venue/market allowlist fail closed. Anything over a cap or outside the allowlist is not put up for approval (no Approve button).
- The audit log on Hedera testnet is a record of intents and decisions.

## What this does not protect
- "One-time" is enforced by Midbook, not by Hyperliquid. Hyperliquid does not limit an agent to one order, and an approval stays active until it is replaced or expires (`valid_until`).
- Vault or sub-account transfers within your own accounts may be agent-signable. Midbook never builds them and M6 blocks them, but that is Midbook's control, not an exchange rule.
- If the server env is compromised, the secrets in it are exposed, including the testnet API wallet key, which could then trade the testnet account outside Midbook's caps. Keep the host and its `.env` private.
- The audit log is evidence, not a control. It does not stop anything.
- This note makes no claim beyond the above. In particular, it makes no quantum-resistance or AI-proof claims.
