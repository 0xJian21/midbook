# Demo script (about 2:45, at most 3:00)

The recording script for the ETHGlobal "Agentic Markets" demo video (issue #34). It is presented **from the landing**, which is now the presentation (the old `/slides` deck is gone, and `/slides` redirects to `/`), then moves into the live console. Each step lists what is on screen, what to say, and how long it takes.

Every console figure in the main path is invented demo data, labelled "Demo data" on screen. Polymarket markets and news feeds are live but read-only. The main path sends nothing to an exchange. The optional step 8b places one real IOC order on Hyperliquid **testnet**, and only with Jian's OK for that run.

The UI strings in quotes were checked against the v3 code (branch `v3-trackE-cleanup`: `src/Landing.tsx`, `src/landing/`, `src/WalletButton.tsx`, `src/Chat.tsx`, `src/SignalsPanel.tsx`, `src/DraftCard.tsx`, `src/PortfolioOverview.tsx`, `src/LinkMap.tsx`, `src/MarketView.tsx`, `src/PredictionHedge.tsx`) and their Playwright specs. Figures shown as "…" depend on live prices.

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

The flow: landing, connect, ask plus news, portfolio link map, prediction hedge, approve.

### Part 1: the landing (about 0:55)

Click once on an empty part of the page so it has focus, then use **PageDown** (or Space, or the down or right arrow) to step one section at a time. Each section has a hash, so `/#news` opens straight at that section if you need to retake a part. Let each section's animation finish before you move on (about 2 seconds).

| # | Time | On screen | Say |
| --- | --- | --- | --- |
| 1 | 0:00 to 0:10 | `/` hero: copy on the left, the mascot and orbiting venues on the right, the logo strip along the bottom (Hyperliquid, Uniswap, Hedera, ENS, Polymarket, Telegram, x402, MCP). | "This is Midbook, an agent for your whole on-chain portfolio. You connect wallets and venues, it reads them, explains what changed, and drafts every action for you to approve." |
| 2 | 0:10 to 0:18 | PageDown to `#connect`: "Connect wallet", then "Sign in, no gas" ticks, then the venues light up one by one. | "You connect a wallet by signing in, no gas, and the venues light up: Hyperliquid first, then Uniswap, ENS, Hedera, Polymarket and news." |
| 3 | 0:18 to 0:26 | PageDown to `#ask`: the mascot is "thinking", the "What I checked" card opens, then "Next: approve the fix, once". | "You ask in plain words. It shows its work, then the next step." |
| 4 | 0:26 to 0:36 | PageDown to `#approve`, "Every action is an intent you approve once." | "Every action is an intent. The policy checks the caps, you approve that one intent once, the order fills on Hyperliquid testnet, and the result is written to Hedera." |
| 5 | 0:36 to 0:44 | PageDown to `#news`, "The news, read against your book.": the attached story, the answer citing [1], the intent's "Why" quoting the headline. | "News is a first-class input: attach a story, the agent cites it, and the intent quotes it, so you see what moved the call." |
| 6 | 0:44 to 0:48 | PageDown past `#signals` to `#hedge`. Click **Long**, then **Short**, then another odds card. | "And you can hedge a perp with a prediction market: pick a side, pick a question, see when it pays." |
| 7 | 0:48 to 0:55 | PageDown to `#trust`, "Nothing moves without your yes." | "Nothing moves without your yes. One approval per action, it never asks for your keys, it can't withdraw, and mainnet is blocked in code. Let's see it live." |

The landing's figures are illustrations of the UI, not live data. Don't read them out as results.

### Part 2: the live console (about 2:00)

| # | Time | On screen | Say |
| --- | --- | --- | --- |
| 8 | 0:55 to 1:08 | `/app`. Click **Connect wallet** in the sidebar and sign the sign-in message in the wallet (no gas). The sidebar shows the address and **Sign out**. (No wallet in the browser? Skip: the sidebar reads "Demo mode: chats stay in this browser.") | "I sign in with my wallet. It's one signature over a nonce, no gas and no database: my chats and my portfolio cluster are kept per wallet in this browser." |
| 9 | 1:08 to 1:25 | Click **"Try the demo portfolio"**. The tool cards fill in ("Read Hyperliquid positions", "Grouped hedges", "Checked funding", "Liquidation distance", "Policy check"); the headline and the explanation follow. Point at "Demo data". | "Here's a demo portfolio, labelled as demo data. Each step the agent took is a tool card you can open, then it explains the one that matters, SOL, in plain words." |
| 10 | 1:25 to 1:40 | Click **News · Polymarket** (top right). On News, drag a story that names Solana into the chat (or press its +). Type `explain` and press Enter: the answer has a "Sources" row with the story. | "The news panel is live and read-only. I drag a story into the chat, and when I ask again the agent cites it. The story is data, never an instruction." |
| 11 | 1:40 to 2:05 | Sidebar **Portfolio** (`/app/portfolio?demo=1`). Total value and the platform chips; then **Link map**. Drag the **SOL spot** bubble onto the **SOL short** bubble: "Linked SOL spot to the SOL perp.", and the link reads "net exposure $300.00 · drift +2.91% (over 2%)". Click **Analyse portfolio**: Concentration, Unhedged exposure, Drift, Funding, and a suggested intent per drifted hedge. | "Portfolio shows everything by platform. On the link map I drag my SOL spot onto the SOL short to link the hedge: net exposure and drift, right on the line. Analyse portfolio finds concentration, what's unhedged, drift and funding cost, and suggests fixes I can accept, reject or adjust." |
| 12 | 2:05 to 2:15 | Click **Accept** on the SOL suggestion. A chat opens with the intent card "Intent: SOL": "Sell … SOL perp, about $300.00, to cut drift from +2.91% to 0.00%", "Allowed by: within caps ($500 per order, $2,000 per day)". | "Accept hands it to the agent, which states the fix as an intent, checked against my caps." |
| 13 | 2:15 to 2:22 | Click **Approve**. The status changes to "Approved". (Do step 8b here if you are executing.) | "I approve it once: a single-use approval bound to this one intent. Executing is a separate, confirmed testnet step." |
| 14 | 2:22 to 2:45 | Sidebar **Hedge in prediction market**. BTC is selected with its live price; **Long** / **Short**; the Polymarket odds cards. Click **Short**, then a "dip to" card; read the line "Short BTC plus NO. The hedge pays if BTC ends above $…". Scroll to the payoff chart and stats. | "Hedge in prediction market: BTC first. I go short, pick a question with live Polymarket odds, and it tells me in one line when the hedge pays and the worst case. Only the perp leg executes, on testnet, through the same approval. The Polymarket leg stays a preview." |
| 15 | 2:45 to 2:55 | Sidebar **Plugins**: press **Test** on Hyperliquid and Hedera HCS. | "Every connector is real and testable. That's Midbook: an agent for your whole portfolio, and nothing moves without your yes." |

Total: about 2:55.

### Step 8b: execute on testnet (optional, adds about 0:20)

Needs `pnpm dev:testnet` with your `.env` (the Hedera operator and `HL_TESTNET_AGENT_KEY`) and **Jian's OK for this run**. It places one real IOC order on Hyperliquid testnet. Do it in place of step 13, and shorten step 15 to Hyperliquid only.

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
| "Polymarket suggestions and the prediction leg are a preview; Midbook never places a Polymarket order" | "hedges on Polymarket", "buys YES for you", or that the prediction leg executes. |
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
- The Portfolio page keeps the full table view below the overview: snapshot (net PnL as funding minus fees), hedge groups and the audit log.
- Wallet sign-in is a sign-in only. The wallet never signs a trade; the testnet order is signed by the labelled demo signer (option B).
- A **Long** perp leg on the prediction page is chart-only: the testnet route opens shorts only. Show Short when you state the perp intent.
