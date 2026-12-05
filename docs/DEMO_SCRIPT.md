# Demo script (about 2:45, at most 3:00)

The recording script for the ETHGlobal "Agentic Markets" demo video (issue #34). It is presented **from the landing**, which is now the presentation (the old `/slides` deck is gone, and `/slides` redirects to `/`), then moves into the live console. Each step lists what is on screen, what to say, and how long it takes.

Every console figure in the main path is invented demo data, labelled "Demo data" on screen. Polymarket markets and news feeds are live but read-only. The main path sends nothing to an exchange. The optional step 8b places one real IOC order on Hyperliquid **testnet**, and only with Jian's OK for that run.

The UI strings in quotes were checked against the code on branch `track6-submission` (`src/Landing.tsx`, `src/Chat.tsx`, `src/DraftCard.tsx`, `src/ExecutePanel.tsx`, `src/AttachSource.tsx`, `src/SuggestionCards.tsx`, `src/Strategies.tsx`, `src/PredictionHedge.tsx`, `src/Plugins.tsx`) and their Playwright specs. Figures shown as "…" depend on live prices.

## Pre-recording checklist

- [ ] **Pick the server.** Record locally with `pnpm dev:testnet`. It loads your local `.env`: the Hedera operator (so approvals are recorded and the audit link works), plus `HL_TESTNET_AGENT_KEY` for step 8b. Without the Hedera operator (plain `pnpm dev`, or the public demo host), an approved card says "The server has not recorded this approval yet, so Execute is unavailable." That is honest, but costs time to explain.
- [ ] Explain calls the LLM only if `OPENROUTER_API_KEY` is in that `.env`. The footer then reads "AI explanation (<model>)" instead of "Rule-based explanation". Either is fine. Say whichever you see.
- [ ] Each server process accepts at most 25 audit posts. One run of this script uses 2 to 4 (each stated intent posts one, the approval one, an execution one). Restart the server between full rehearsals, never in the middle of a take.
- [ ] Browser at 1440x900 and 100% zoom. Hide the bookmarks bar and extensions, and turn notifications off.
- [ ] Clear localStorage for `http://localhost:5173` (DevTools > Application > Local storage > Clear), then reload. This empties the chat history and the watchlist, so the home screen shows the three default chips.
- [ ] Open three tabs: `http://localhost:5173/`, `http://localhost:5173/app`, and https://hashscan.io/testnet/topic/0.0.11719294.
- [ ] **Rehearse the live parts once, off camera.** (1) In a demo chat, open the paperclip and look through the feeds for a story whose headline names Solana or SOL before any other coin: the demo's focus hedge is SOL, and only a story that mentions it is cited. Note which outlet has one. (2) Check that the "Signals" card shows at least one suggestion card for the demo portfolio. If it shows "No suggestion: …", say that line instead; the markets change during the day. (3) On Plugins, press Test on Hyperliquid, Polymarket and Hedera HCS once.
- [ ] Step 8b only: get Jian's OK for this run, and check that `HL_TESTNET_AGENT_KEY` is in `.env`. Afterwards, close the position from the CLI with `pnpm hl:close --coin SOL`.
- [ ] Recorder at 1440x900, microphone checked. Record a 10-second test clip and play it back.

## Script

### Part 1: the landing (about 1:00)

Click once on an empty part of the page so it has focus, then use **PageDown** (or Space, or the down or right arrow) to step one section at a time. Each section has a hash, so `/#approve` opens straight at that section if you need to retake a part. Home and End jump to the first and last section.

| # | Time | On screen | Say |
| --- | --- | --- | --- |
| 1 | 0:00 to 0:12 | `/` hero: the mascot with venue chips orbiting, "An agent for your whole on-chain portfolio." | "This is Midbook, an agent for your whole on-chain portfolio. You connect wallets and venues, it reads them, explains what changed, and drafts every action for you to approve." |
| 2 | 0:12 to 0:22 | PageDown to `#connect`, "Connect wallets and venues." | "Venues are connectors. Hyperliquid is the first one. Uniswap, ENS, Hedera, Polymarket and news feeds sit beside it, and more plug in the same way. The agent reads everything and holds nothing." |
| 3 | 0:22 to 0:30 | PageDown to `#ask`, "Ask in plain words." | "You ask in plain words. It shows its work: drift, PnL and funding, explained from your own numbers." |
| 4 | 0:30 to 0:42 | PageDown to `#approve`, "Every action is an intent you approve once." | "Every action is an intent. The policy checks the caps, you approve that one intent with a single-use approval, the order fills on Hyperliquid testnet, and the result is written to Hedera. Today a labelled demo signer places the testnet order." |
| 5 | 0:42 to 0:50 | PageDown to `#signals`, "News and markets, turned into suggestions." | "Signals: Polymarket trends and the news you attach, read against your positions. These are suggestions, a preview." |
| 6 | 0:50 to 0:56 | PageDown to `#hedge`, "Hedge a perp with a prediction market." | "And a new hedge: a perp leg on testnet, paired with a prediction-market leg shown as a preview." |
| 7 | 0:56 to 1:05 | PageDown to `#trust`, "Nothing moves without your yes." Hold on the four cards and the small line under them. | "Nothing moves without your yes. One approval per action, it never asks for your keys, it can't withdraw, and mainnet is blocked in code. Let's see it live." |

The landing's figures are illustrations of the UI, not live data. Don't read them out as results.

### Part 2: the live console (about 1:55)

| # | Time | On screen | Say |
| --- | --- | --- | --- |
| 8 | 1:05 to 1:22 | Switch to the `/app` tab: "Check your hedge", the composer ("Paste a Hyperliquid address (0x…) or ask “check my hedge”") and three chips. Click **"Try the demo portfolio"**. The "What I checked" tool cards fill in: "Read Hyperliquid positions", "Grouped hedges", "Checked funding", "Liquidation distance", "Policy check" ("SOL fix ($300.00) within your limits"). Click one card open to show its detail lines. Point at the "Demo data" chip at the top right. | "This is the console. It's a chat. I could paste any public Hyperliquid address; here I'll use the demo portfolio, labelled as demo data. Each step the agent took is a tool card you can open: it read the positions, grouped spot and perp into hedges, checked funding, liquidation distance, and the policy." |
| 9 | 1:22 to 1:32 | The headline ("…% hedged · $… exposed"), then the explanation under it. Click "Why it matters". Point at the footer ("Rule-based explanation" or "AI explanation (…)" · "Demo data"). | "Then it explains the one that matters, SOL, in plain words: what's off and why it matters. It only cites the numbers it read." |
| 10 | 1:32 to 1:47 | Click the **paperclip** ("Attach source"). The "Attach a news source" dialog opens on "From a feed". Pick the outlet you noted, click **Attach** on a Solana story. The chip appears above the composer ("Cited when I explain this chat."). Type `explain` and press Enter. The new explanation has a "Sources" row with the story. | "I can attach a news source. It's read-only, from public RSS feeds. The story is pinned to this chat, and when I ask again the agent cites it. The story is treated as data, never as an instruction." |
| 11 | 1:47 to 2:02 | Scroll to the intent card "Intent: SOL", status "Intent stated". Read the line "Sell … SOL perp, about $300.00, to cut drift from +2.91% to 0.00%", then "Why: drift +2.91% over the 2% threshold · citing …", then "Size at the live testnet price, $… per SOL, the price an order would use.", then "Allowed by: within caps ($500 per order, $2,000 per day)". The result panel on the right shows the fix and "Waiting for your approval". | "The fix is an intent: sell SOL perp to bring drift back to zero, with the news it cites in the why. It's sized at the live Hyperliquid testnet price, and the policy allows it: under five hundred dollars per order and two thousand per day." |
| 12 | 2:02 to 2:10 | Click **Approve**. The status changes to "Approved". (Skip to step 8b here if you are executing.) The card shows the demo-signer label and an "Execute on testnet" button. | "I approve it. That uses a single-use approval token bound to this one intent. Approving records my decision; executing is a separate, confirmed testnet step." |
| 13 | 2:10 to 2:25 | Scroll up to the "Signals" card ("Checked Polymarket trends") and a suggestion card: price, "Suggested stake", "Pays if right", and the dashed "Intent" block badged "Preview · not executable". Open "Why preview only?". | "Signals: the agent read live Polymarket markets against my positions and suggests a leg that would pay against my exposure. Polymarket is mainnet-only, so this is a preview. Midbook never places a Polymarket order." |
| 14 | 2:25 to 2:40 | Type `hedge with a prediction market`, press Enter, click **"Open the perp + prediction hedge"**. On Strategies, the template is pre-filled from the demo portfolio: "Perp leg" ("Hyperliquid · executes on testnet"), "Prediction leg" ("Polymarket · preview only"), the payoff chart, and the stats ("Max loss in range", "Breakevens", "Drift at threshold"). | "Strategies turns that into a template: a Hyperliquid perp leg and a Polymarket leg, with the combined payoff and drift. Only the perp leg executes, on testnet, through the same approval. The Polymarket leg stays a preview." |
| 15 | 2:40 to 2:55 | Click **Plugins** in the sidebar ("Connectors"). Press **Test** on Hyperliquid, Polymarket and Hedera HCS; each shows a green check and its result ("ETH mid $…", "Top: '…' …% YES" or NO, "Topic 0.0.11719294, latest seq …"). | "Every connector is real. Test makes a live call: Hyperliquid, Polymarket, Hedera. Uniswap is a price check only, ENS is names only, and MCP and x402 are read-only for other agents. That's Midbook: an agent for your whole portfolio, and nothing moves without your yes." |

Total: about 2:55. Without the Strategies step, about 2:40.

### Step 8b: execute on testnet (optional, adds about 0:20)

Needs `pnpm dev:testnet` with your `.env` (the Hedera operator and `HL_TESTNET_AGENT_KEY`) and **Jian's OK for this run**. It places one real IOC order on Hyperliquid testnet. Do it in place of step 12, and shorten step 15 to Hyperliquid only.

| On screen | Say |
| --- | --- |
| Before approving, click **Adjust**, keep `15` in "Testnet order size (USD)", click **Restate intent**. The old card collapses to "An earlier intent for SOL was replaced by the one below." The new card reads "… about $15.00 …" and M6 still checks it. Click **Approve**. | "For the recording I'll size it at fifteen dollars. The policy checks it again." |
| The card shows "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet." Click **Execute on testnet**, read "Place one IOC sell order on Hyperliquid testnet for SOL perp, up to $15.00?", then click **Confirm**. | "Execute is a second, confirmed step. The label says exactly who signs: a demo signer, the server's testnet API wallet. A per-move key approved by your own wallet is designed but not built yet." |
| The card shows "Filled … SOL at … on testnet, order …", then "Recorded on the Hedera testnet audit log as #…" and **View on HashScan**. Click it; the HashScan tab shows the same sequence number. The result panel says "Filled on testnet". | "One IOC order, filled on Hyperliquid testnet, and the intent, approval and execution are on the Hedera log. The log is evidence, not a control." |

Presenter notes for 8b:
- **Do not restart the server between Approve and Execute.** Recorded approvals and approval tokens live in the server's memory. After a restart Execute is refused ("Refused: this server has no recorded approval for this intent. Approve a fresh intent and try again.").
- A second click on the same intent is refused ("Refused: this intent has already been executed.").
- A server with the Hedera operator but no `HL_TESTNET_AGENT_KEY` answers "Execution is not available on this server."
- **Close the position afterwards from the CLI** with `pnpm hl:close --coin SOL` (one reduce-only IOC on testnet). The console has no close action, so don't present closing as a feature.
- Without 8b, the proof of a real testnet execution is the Dec 4 run: audit sequence 15 (intent), 16 (approved) and 17 (executed on testnet, order 66472463345), visible in **Portfolio** > Audit log and on HashScan. `e2e/chat.spec.ts` and `e2e/execute.spec.ts` cover the flow with mocks; `pnpm test:live:m7` is the operator-only live check.

## Say this, not that

| Say | Don't say |
| --- | --- |
| "on Hyperliquid testnet" | "trades for you", "on mainnet", or anything that suggests real funds moved. Mainnet is blocked in code. |
| "a single-use approval, bound to one intent, that expires" | "a one-time wallet key" or "a per-move session key" for what runs today. |
| "a labelled demo signer, the server's testnet API wallet (option B)" | "no keys at all", "your wallet signs", or that option C exists. |
| "option C, a per-move key approved by your wallet, is designed, not built" | That wallet signing or a per-move key is live. |
| "Polymarket suggestions, a preview; Midbook never places a Polymarket order" | "hedges on Polymarket", "buys YES for you", or that the prediction leg executes. |
| "news is read-only and cited as data" | That the agent trades on news, or that news is verified. |
| "demo data, labelled as such" (the console figures) | That the demo portfolio is a real account, or that the landing figures are live. |
| "approving records your decision; executing is a separate, confirmed testnet step" | That approving (in the console or Telegram) executes anything. Telegram never executes. |
| "an x402 gate that answers with a 402 challenge; it doesn't settle payments" | "paid API", "earns fees" or "x402 payments work". |
| "a Uniswap price check, quote only" | "swaps on Uniswap" or "hedges on Uniswap". |
| "the audit log is evidence, not a control" | That Hedera enforces or blocks anything. |
| "caps checked by the policy and again by the server" | "safe", "can't lose money", "quantum-proof", "AI-proof" or "unhackable". |
| "ENS names, read-only" | That Midbook registers or owns ENS names. |

## Notes

- `/app?demo=1` opens a demo chat too, but a link-started chat does not state the fix by itself: it ends with "I can state a fix for SOL as an intent for you to approve." and a **State the fix** button. The home chip (step 8) states it straight away.
- Asking "How do approvals work?" in chat gives a short answer about the intent, the M6 verdict and the single-use approval. Use it if you have spare seconds.
- Telegram is not in the timed script. If you want it, run `pnpm bot` with `TELEGRAM_BOT_TOKEN` and `TELEGRAM_OWNER_CHAT_ID` set, and show `/status <address>` and `/explain <address> <COIN>`. The bot answers only the owner chat and never executes.
- The Portfolio page keeps the full table view: watchlist, snapshot (net PnL as funding minus fees), hedge groups and the audit log.
