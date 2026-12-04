# Demo script (2-3 minutes)

An outline for a presenter. Every figure below is invented demo data and the UI labels it "Demo data". Nothing here sends anything to the exchange, except step 4b, which places one real order on Hyperliquid testnet.

Setup: `pnpm dev`, then open `/app?demo=1`. (On the idle `/app` page, the "Try demo data" link goes to the same view.) The landing page at `/` has the product pitch and security section if you want a 15-second opener.

Checked on 2026-12-04 by running the dev server and clicking through `/app?demo=1` in a headless browser. Each step notes what was and was not checked.

## 1. Hedge groups (about 30 s)
The Hedge groups table shows three groups:
- **HYPE**: hedged, drift 0.00%.
- **ETH**: drifted, +30.00% under-hedged (spot $30,000.00, perp short $21,000.00).
- **SOL**: drifted, +2.91% under-hedged (spot $10,300.00, perp short $10,000.00), and near liquidation (liquidation distance +10.00%).

Only drifted groups have a State intent button (ETH and SOL; HYPE has none). Checked in the UI.

## 2. Explain (about 20 s)
Each group row has an Explain icon (including the hedged HYPE row). Click it on HYPE. The panel is titled "Explain: HYPE" and has "What's off", "Why it matters" and "Safe to ignore". With no `OPENROUTER_API_KEY` the footer is "Rule-based explanation · Demo data", which is all the demo needs. With a key set, the dev server's `/api/explain` can call the LLM instead; do not make the demo depend on that. Checked in the UI without a key.

## 3. An intent over the cap is denied (about 30 s)
Click State intent on ETH.
- "Sell 3 ETH perp, about $9,000.00, to cut drift from +30.00% to 0.00%".
- Rule: "Over the per-order cap of $500.00, so Midbook won't put this intent up for approval."
- There is no Approve button. Only Reject.
- "Nothing is sent to the exchange."

Click Reject: the status becomes Rejected and the decision is recorded. Checked in the UI.

## 4. An intent inside the caps is approved (about 30 s)
Click State intent on SOL.
- "Sell 3 SOL perp, about $300.00, to cut drift from +2.91% to 0.00%".
- Rule: "Allowed by: within caps ($500 per order, $2,000 per day)".
- Click Approve. The status becomes Approved with a time, and Approve and Reject disappear. Approving records your decision only; nothing is sent to the exchange.

Checked in the UI.

## 4b. Execute on testnet (about 30 s, optional, needs Jian's OK for the run)
Needs `pnpm dev:testnet` (loads `.env`: the Hedera operator env and `HL_TESTNET_AGENT_KEY`; names only). The server only executes an approval it recorded itself, so state and approve the intent in the same server session, with the Hedera post succeeding.
- Before step 4, type `15` into "Testnet order size (USD)" (placeholder "full drift") under the Hedge groups table, so the SOL intent is about $15, not $300. M6 still checks it, and the field is on every build (dev server and `pnpm start`), so a deploy with the demo signer can show this step too.
- After Approve, the card shows the label "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." and an "Execute on testnet" button.
- Click it, read the confirm line ("Place one IOC sell order on Hyperliquid testnet for SOL perp, up to $15.00?"), then Confirm. The card shows the fill ("Filled … SOL at … on testnet, order …") or the refusal in words, and the audit log shows "Executed on testnet".
- Clicking again on the same intent is refused ("already been executed"). Close the position afterwards with `pnpm hl:close --coin SOL`.

**Not live-checked.** The flow is covered by mocked Playwright tests (`e2e/execute.spec.ts`); the live run is `pnpm test:live:m7`, run by the operator.

Presenter notes for 4b:
- **Do not restart the server between Approve and Execute.** Recorded approvals and approval tokens live in the server's process memory, so a restart forgets them and Execute is refused ("no recorded approval"). State and approve a fresh intent after any restart. The day-cap ledger (`.midbook/m7-daily.json`) does persist.
- **Say it is option B.** The box's testnet API wallet signs in place of your wallet, as the card label says. Option C (a fresh one-time key your wallet approves per move) is not built: it needs a wallet signature for `approveAgent` that the server cannot produce.
- **Closing the position is CLI only.** The console has no close action. After the demo the operator runs `pnpm hl:close --coin SOL` (one reduce-only IOC). Do not present closing as a console feature.

## 5. The audit log on HashScan (about 20 s)
The Audit log panel below the groups lists events from the Hedera testnet topic `0.0.11719294` (from `hcs.config.json`). Every HashScan link goes to the topic page, https://hashscan.io/testnet/topic/0.0.11719294. Per-message HashScan pages 404 on testnet, so entries show their sequence number instead.

Each intent, denial, approval and rejection should post one event (Intent stated, Denied, Approved, Rejected) through `POST /api/audit`. That needs the dev server and the Hedera operator env (`HEDERA_ACCOUNT_ID`, `HEDERA_PRIVATE_KEY`; names only, see `.env.example`).

**Checked without operator env:** `GET /api/audit` still loads the topic from the public mirror, and every HashScan link is the topic page. **Without operator env, posting does not work:** `POST /api/audit` returns 503 (`not_configured`) and the panel shows "The last event could not be recorded on Hedera. The console keeps working." Before presenting this step, run it once with the operator env set and confirm new events appear on the topic (and on HashScan). Existing sequence numbers on the topic are from earlier runs, not from this script.

## 6. Telegram alert with Approve (about 30 s)
Start `pnpm bot` with `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_CHAT_ID` and `TELEGRAM_DEMO_ALERT=1` (exactly `1`; names only here, values in your local `.env`). On startup the bot sends the owner one "Demo data" drift intent for the demo SOL group, with Approve and Reject buttons. Approve and Reject only record the decision in that bot process (M4 `decideAndEmit`); nothing is sent to the exchange. Only the owner chat is accepted. Optionally send `/explain <address> SOL` for the same three-part explanation the console shows (rule-based without `OPENROUTER_API_KEY`).

**Not live-checked.** No bot was started and no Telegram message was sent (that needs a token). This step is described from `server/telegram/run.ts` and `bot.ts`, and is covered by the unit tests in `server/telegram/`.

**Audit wiring (merged, PR #22):** `server/telegram/run.ts` passes the audit hook (`makeTelegramAuditOnEvent`) to `createBot`, so a Telegram Approve or Reject is posted to the audit log when the Hedera operator env is set. Not live-checked; without it nothing is posted.

## 7. The snapshot (about 20 s)
On the same demo view, the Snapshot card shows net PnL (funding minus fees) with a "Demo data" chip. The default range is 30D: +$76.21 (funding +$88.01, fees −$11.80). There is a Cumulative/Daily chart and 7D, 30D and All range toggles (All will show a larger total). The demo view makes no Hyperliquid info API calls (`e2e/data-source.spec.ts` asserts this). Checked in the UI.

## Not part of the demo
Mainnet execution and option C (a one-time key approved by your wallet) are not built. The MCP/x402 API, Uniswap quotes and ENS are built but read-only or quote-only, and the x402 endpoint settles no payment. Do not present anything beyond that as working.
