# Keys and secrets

What Midbook does with keys today, what the M7 plan is, and what that does and does not protect. The security model itself is in [SPEC.md](SPEC.md).

## Today (Phase 1, read-only)
- Midbook holds no Hyperliquid key and no trade key. The Hyperliquid integration uses the public info API only. Approving a draft records a decision and sends nothing to the exchange.
- Secrets are read only from server-side env (`server/`, `scripts/`). They are never given a `VITE_` name, never imported from `src/`, never committed, and never printed. [.env.example](../.env.example) lists names only.
- Server-side secrets in use:
  - `OPENROUTER_API_KEY`: Explain. Without it, Explain returns the rule-based text.
  - `TELEGRAM_BOT_TOKEN` and `TELEGRAM_OWNER_CHAT_ID`: the bot. Only the owner chat is accepted.
  - `HEDERA_ACCOUNT_ID` and `HEDERA_PRIVATE_KEY`: the Hedera operator. Needed only to create the audit topic and post audit messages.
- Hedera is testnet only. The only transactions are one topic create and audit messages. Midbook never transfers HBAR.

## M7 plan (not built)
- There is no standing trade key and no standing Hyperliquid agent wallet.
- After the user confirms a drafted move and M6 (caps and allowlist) allows it, the user signs a readable `approveAgent` for a fresh, trade-only key for that move. Midbook uses it for exactly one order.
- The agent wallet key is only ever read from env at execution time, and is never printed or stored.
- Only order and cancel actions are built. That limit is in Midbook's action builder, not a Hyperliquid restriction.

## What this protects
- No standing trade key means there is no long-lived key for Midbook to leak or misuse between moves.
- An agent key cannot withdraw or send funds to another address.
- M6 caps ($500 per order, $2,000 per day) and the venue/market allowlist fail closed. Anything over a cap or outside the allowlist is not drafted for approval (no Approve button).
- The audit log on Hedera testnet is a record of drafts and decisions.

## What this does not protect
- "One-time" is enforced by Midbook, not by Hyperliquid. Hyperliquid does not limit an agent to one order, and an approval stays active until it is replaced or expires (`valid_until`).
- Vault or sub-account transfers within your own accounts may be agent-signable. Midbook never builds them and M6 blocks them, but that is Midbook's control, not an exchange rule.
- If the server env is compromised, the secrets in it are exposed. Keep the host and its `.env` private.
- The audit log is evidence, not a control. It does not stop anything.
- This note makes no claim beyond the above. In particular, it makes no quantum-resistance or AI-proof claims.
