# Demo script (about 2:30, at most 3:00)

The recording script for the ETHGlobal "Agentic Markets" demo video (issue #34). Each step lists what is on screen, what to say, and how long it takes. Every console figure is invented demo data, and the UI labels it "Demo data". Nothing in the main path sends anything to an exchange. Optional step 4b places one real order on Hyperliquid **testnet**.

Checked against `main` at `9eba672` on 2026-12-05 by clicking through `/slides` and `/app?demo=1` at 1440x900 on the Vite dev server with no `.env`. The quoted UI strings come from that run. The Telegram steps were checked against `server/telegram/` and its mocked tests, not re-run against the real Telegram API for this script. Run them once before recording (see the checklist).

## Pre-recording checklist

- [ ] **Pick the server.** Record locally with `pnpm dev:testnet`. It loads your local `.env`: the Hedera operator, plus `HL_TESTNET_AGENT_KEY` for step 4b. With the Hedera operator set, Approve posts to the audit topic and the card stays clean. Without it (plain `pnpm dev`, or the public demo host), the audit panel shows "The last event could not be recorded on Hedera. The console keeps working." The approved card then shows "The server did not record this approval, so Execute is unavailable. State the intent again." Both lines are honest, but explaining them costs time.
- [ ] Explain calls the LLM only if `OPENROUTER_API_KEY` is in that `.env`. With it, the footer reads "AI explanation (<model>)" instead of "Rule-based explanation". Either is fine. Say whichever you see.
- [ ] Each server process accepts at most 25 audit posts. One run of this script uses 3, or 5 with step 4b. Restart the server between full rehearsals, never in the middle of a take.
- [ ] Browser window at 1440x900 and 100% zoom. Hide the bookmarks bar and extensions, and turn notifications off.
- [ ] Clear localStorage for the origin (DevTools > Application > Local storage > Clear), then reload. This removes earlier intents, decisions and watchlist entries.
- [ ] Open three tabs in this order: `http://localhost:5173/slides#1`, `http://localhost:5173/app?demo=1`, and https://hashscan.io/testnet/topic/0.0.11719294, scrolled to show sequence numbers 15 to 17.
- [ ] Telegram: run `pnpm bot` in a terminal with `TELEGRAM_BOT_TOKEN` and `TELEGRAM_OWNER_CHAT_ID` set. Values stay in your `.env`; only the names appear here. Wait for the "Midbook Telegram bot started" log line. Send `/status` and `/explain` once off camera to confirm the bot answers. Pick a public Hyperliquid address that holds a spot long and a perp short on the same coin, and keep it in your clipboard. Open the bot chat in Telegram Desktop or Web and clear older messages.
- [ ] Optional: set `TELEGRAM_DEMO_ALERT=1` (exactly `1`). On startup the bot then sends one "Demo data" SOL drift intent with Approve and Reject buttons.
- [ ] Step 4b only: get Jian's OK for this run, and check that `HL_TESTNET_AGENT_KEY` is in `.env`. Keep `pnpm dev:testnet` running from step 5 until the fill appears.
- [ ] Recorder at 1440x900, microphone checked. Record one 10-second test clip and play it back.

## Script

| # | Time | On screen | Say |
| --- | --- | --- | --- |
| 1 | 0:00 to 0:20 | `/slides#1`, titled "An agent for your whole on-chain portfolio". Press the right arrow once for slide 2, "Basis hedges break silently". Press it three more times for slide 5, "From address to audited testnet order". | "Midbook is an agent for Hyperliquid basis traders: spot long, perp short. These hedges break quietly. Sizes drift, funding flips, liquidation creeps closer, and nobody watches the pair around the clock. Midbook watches each hedge and explains what's off. It states the fix as an intent and sends an order only after you approve it, on testnet." |
| 2 | 0:20 to 0:35 | Switch to the `/app?demo=1` tab. Point at the "Demo data" chip, then at the Hedge groups table: HYPE hedged at 0.00%, ETH drifted at +30.00%, SOL drifted at +2.91% with "Near liquidation". | "This is the console on demo data, and it's labelled as demo data. Legs on the same coin are grouped into one hedge. HYPE is fine. ETH is thirty percent under-hedged. SOL drifted a little and is ten percent from liquidation." |
| 3 | 0:35 to 0:55 | Click the Explain icon on the ETH row. The "Explain: ETH" panel shows "What's off", "Why it matters" and "Safe to ignore". | "Explain puts it in plain words: what's off, why it matters, and what's safe to ignore. It cites the group's own numbers. It also says what the data can't show: lending yield, fees and slippage are 'not available', so it never invents a net PnL." |
| 4 | 0:55 to 1:15 | Click State intent on ETH. The card reads "Sell 3 ETH perp, about $9,000.00, to cut drift from +30.00% to 0.00%", with the rule line "Over the per-order cap of $500.00, so Midbook won't put this intent up for approval." It has no Approve or Reject button. Point at "Onchain hedge alternative: spot price check" (Uniswap v3 QuoterV2, Ethereum, WETH/USDC 0.05%). | "To fix ETH, Midbook states an intent: sell three ETH perp, about nine thousand dollars. The policy says no. That's over the five-hundred-dollar per-order cap, so there's no Approve button at all. Underneath is a live Uniswap v3 price check for the spot side. It's only a quote. Nothing is swapped." |
| 5 | 1:15 to 1:35 | Click State intent on SOL. The card reads "Sell … SOL perp, about $300.00, to cut drift from +2.91% to 0.00%", then "Size at the live testnet price, …", then "Allowed by: within caps ($500 per order, $2,000 per day)". Click Approve. The status changes to Approved, with a time. | "SOL's fix is about three hundred dollars. That's inside the caps, so it goes up for approval. The size uses the live Hyperliquid testnet price. I approve it. Approving only records my decision. Nothing goes to the exchange yet." |
| 6 | 1:35 to 1:55 | Scroll to the Audit log ("Topic 0.0.11719294"). Show the newest events, then the Dec 4 entries: #15 Intent stated, #16 Approved, and #17 Executed on testnet, "SOL sell $15.00, order 66472463345 filled". Switch to the HashScan tab and show the same sequence numbers on the topic. | "Every intent, denial, approval and execution goes to a Hedera Consensus Service topic on testnet. This is yesterday's run: a fifteen-dollar SOL intent, approved, then executed on Hyperliquid testnet. Order 66472463345, filled. HashScan shows the same messages. The log is evidence, not a control." |
| 4b | adds about 0:25, optional | See "Step 4b" below. Do it right after step 5, and shorten step 7 to `/status` only. | |
| 7 | 1:55 to 2:15 | The Telegram chat. Send `/status <address>` and show the reply (hedge groups, drift, funding, liquidation distance). Send `/explain <address> <COIN>` and show the three-part reply. If you set `TELEGRAM_DEMO_ALERT=1`, scroll to the demo SOL intent with its Approve and Reject buttons. | "Midbook is Telegram-first. Status and Explain work from the chat. Alerts for drift, funding flips and liquidation distance land here too, and an allowed intent comes with Approve and Reject buttons. The bot only accepts my own chat, and Telegram never executes anything." |
| 8 | 2:15 to 2:22 | `/slides#7`, "Built on Hyperliquid, Hedera, Uniswap and ENS". | "Other agents can read the same data over MCP, through two read-only tools. An x402 payment gate answers with a 402 challenge. It doesn't settle payments yet." |
| 9 | 2:22 to 2:35 | `/slides#6`, "Caps, approval, testnet, and honest limits". Hold on the "Honest limits" box. | "The safety model: five hundred dollars per order, two thousand per day, an allowlist that fails closed, a human approval every time, and a testnet host pinned in code. Today a labelled demo signer, the server's own testnet API wallet, signs the order. That's option B. Option C, a fresh one-time key that your wallet approves for each move, is designed but not built. That's Midbook." |

Total: about 2:35 without step 4b, about 3:00 with it.

### Step 4b: execute on testnet (optional, about 25 s)

This step needs `pnpm dev:testnet` with your `.env` (the Hedera operator and `HL_TESTNET_AGENT_KEY`), and Jian's OK for this run. It places one real IOC order on Hyperliquid testnet.

| On screen | Say |
| --- | --- |
| Before step 5, type `15` into "Testnet order size (USD)" (placeholder "full drift") under the Hedge groups table. The SOL intent is then about $15 instead of $300, and M6 still checks it. | In step 5, say "fifteen dollars" instead of "three hundred". |
| After Approve, the card shows the label "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." It also shows an "Execute on testnet" button. Click it, read the line "Place one IOC sell order on Hyperliquid testnet for SOL perp, up to $15.00?", and click Confirm. | "An approved intent can be executed on testnet, after a second confirm. The label says exactly who signs: the demo signer, option B." |
| The card shows "Filled … SOL at … on testnet, order …", or the refusal in words. The audit log adds "Executed on testnet". | "One IOC order, filled on Hyperliquid testnet, and the execution is on the Hedera log." |

Presenter notes for 4b:
- **Do not restart the server between Approve and Execute.** Recorded approvals and approval tokens live in the server's memory. After a restart, Execute is refused ("no recorded approval"), so you must state and approve a fresh intent. The day-cap ledger (`.midbook/m7-daily.json`) survives a restart.
- **A second click on the same intent is refused** ("Refused: this intent has already been executed.").
- **Close the position afterwards from the CLI** with `pnpm hl:close --coin SOL`, which sends one reduce-only IOC on testnet. The console has no close action, so don't present closing as a feature.
- Execute is offered only after the server records the approval. A server without the Hedera operator records nothing, so it never offers Execute. That includes the public demo host. A server with the Hedera operator but no `HL_TESTNET_AGENT_KEY` answers "Execution is not available on this server."

The same flow ran live on Dec 4 at 4:28 PM MYT (audit seq 15 to 17, order 66472463345). `e2e/execute.spec.ts` covers it with mocks. `pnpm test:live:m7` is the live check, run by the operator only.

## Say this, not that

| Say | Don't say |
| --- | --- |
| "on Hyperliquid testnet" | "trades for you", "on mainnet", or anything that suggests real funds moved. Mainnet is blocked in code. |
| "demo data, labelled as such" (the console figures) | That the demo portfolio is a real account. |
| "a labelled demo signer, the server's testnet API wallet (option B)" | "no keys", "your wallet signs", or "a one-time key" for what runs today. |
| "option C is designed, not built" | That option C, wallet signing or a per-move key exists. |
| "approving records your decision; executing is a separate, confirmed testnet step" | That approving in Telegram executes anything. Telegram never executes. |
| "an x402 payment gate that answers with a 402 challenge; it doesn't settle payments" | "paid API", "earns fees" or "x402 payments work". |
| "a Uniswap price check, quote only" | "swaps on Uniswap" or "hedges on Uniswap". |
| "the audit log is evidence, not a control" | That Hedera enforces or blocks anything. |
| "caps checked by the policy and again by the server" | "safe", "can't lose money", "quantum-proof", "AI-proof" or "unhackable". |
| "ENS names, read-only" | That Midbook registers or owns ENS names. |

## Notes

- The `/slides` deck has 10 slides. Arrow keys, Space, Home and End move between them, and `/slides#N` opens slide N.
- Slide 9 ("Planned, not built") still lists "Explain in Telegram". The `/explain` command shipped in PR #55, though Explain next to each alert, as the slide words it, is still unbuilt. Slide 7 says the Uniswap and ENS reads are served by the dev server, but PR #56 added them to the production server too. The script skips slide 9 and stays off those slide 7 lines.
- On the idle `/app` page, the "Try demo data" link opens the same demo view.
- The timed script leaves out the Snapshot card, which shows net PnL as funding minus fees (+$76.21 over 30D in the demo). Show it only if you have spare seconds.
