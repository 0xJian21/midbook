# Midbook demo script (3 to 3.5 minutes)

Read in your own voice. Each row is what you say, then what you click. Timings are targets.
Live URL: the one in `~/dev/midbook-wt/run/url.txt`. Testnet only; caps $500 per order, $2,000 per day.

## Before you press record (5 minutes)

1. In the browser you record from, open the landing signed out and wait 30 s: that warms the demo wallet's Net PnL (cached for an hour) and preloads the app. A cold Net PnL takes about 15 s.
2. Open `/app` in the same browser and sign in (Privy). Wait until the button reads your name, not "Loading sign-in…".
3. In a second tab, open `/app/portfolio` once while signed out (or in a private window) to check the demo wallet loads.
4. Close the Signals panel. Collapse nothing else.
5. Hyperliquid testnet: the demo signer must hold testnet USDC. One order is about $300 of SOL.
6. If the tunnel shows a Cloudflare error page, wait 30 s and reload: it reconnects on the same URL.

## Beat 1: the problem and what Midbook does (0:00 to 0:45). Landing as slides

| Time | Say | Click |
|---|---|---|
| 0:00 | "If you run a basis trade on Hyperliquid, long spot and short the perp, your hedge drifts every day. Funding flips, prices move, and you find out when you're close to liquidation." | Landing hero, no scroll. |
| 0:12 | "Midbook is an agent for your whole on-chain portfolio. It reads your wallets, explains what's off in plain dollars, and states every fix as an intent you approve once." | Scroll to step 01 Connect; let the cursor play. |
| 0:25 | "It never holds keys and can never withdraw. Every intent, approval and fill is written to Hedera, and the agent has its own ENS name." | Scroll to step 04 Signals (the dollar lines). |
| 0:38 | "Let me show you the real thing." | Click **Try Midbook** (top right). |

## Beat 2: live demo (0:45 to 2:45)

| Time | Say | Click |
|---|---|---|
| 0:45 | "This is a real public Hyperliquid trader, read-only: spot HYPE and Bitcoin, hedged with perp shorts." | Sidebar **Portfolio** (signed-out tab, or point at the Demo wallet banner). |
| 0:55 | "About $330k of value, and Net PnL from funding minus fees, live from Hyperliquid. Positions, the link map between wallets and venues, and every audit event." | Click tabs **Positions**, **Link map**, **Activity**, back to **Overview**. |
| 1:10 | "Your own wallet goes in with one click. No keys, no signing." | Point at **Link your wallet**. Do not click. |
| 1:15 | "Now the agent. I'll load the sample book, which has a SOL hedge that drifted." | Sidebar **New chat**; type `show me the sample portfolio`, Enter. |
| 1:25 | "It read the positions, grouped each spot with its short, checked funding, liquidation distance and my caps, and stated a fix." | Expand **What I checked** for a second, then scroll to the **Intent: SOL** card. |
| 1:40 | "In dollars: I hold 103 SOL. If SOL drops 10% I lose about a thousand dollars; after this order the short pays the same back. Net zero. It's $300, inside my $500 cap." | Point at the four dollar lines, then **Allowed by: within caps**. |
| 1:55 | "I approve this one move. The approval is single-use and expires." | Click **Approve**. |
| 2:00 | "Then one order on Hyperliquid testnet." | Click **Execute on testnet**, then **Confirm**. Wait for "Filled … on testnet, order …". |
| 2:10 | "Filled. And the receipt: intent, my approval and the fill, each on Hedera, signed off by midbook.eth." | Click **Verify** on the Hedera receipt; then **HashScan** if time allows. |
| 2:20 | "Strategies run the same way. The basis hedge is one click into the chat." | Sidebar **Strategies**, click **Run in chat** on Basis hedge. Let the agent read; do not wait for the answer. |
| 2:30 | "Uniswap LPs are long ETH too. Midbook shorts the LP's ETH on Hyperliquid so it stays delta-neutral, and you keep the fees." | Sidebar **LP and margin**; point at the four lines and the animation. |
| 2:40 | "And the agent's identity is an ENS name on Sepolia." | Click the **midbook.eth** chip in the sidebar. |

If the Execute step fails on stage, say "testnet is slow, here's one from earlier" and open a chat with a fill from your rehearsal.

## Beat 3: sponsor tech and what's next (2:45 to 3:20)

| Time | Say | Click |
|---|---|---|
| 2:45 | "Under the hood: Hyperliquid for positions and execution, Uniswap for LP reads and the spot price check, Hedera consensus for the audit trail, and ENS for the agent's identity." | Settings → **Plugins** (the cards). |
| 2:58 | "Next, every user gets their own subname, like alice.midbook.eth, as their agent ID, and the agent's ENS text records become an agent card it can list in an agent marketplace." | Stay on Plugins, or back to the landing footer. |
| 3:08 | "Polymarket hedges are in the calculator today; placing them in-app comes next." | None. |
| 3:15 | "Midbook. An agent for your whole on-chain portfolio. Thanks." | End on the landing hero. |

## Notes

- "hedge my BTC" works on your own signed-in book when it holds BTC spot that has drifted or has no short yet. The public demo wallet's BTC is already hedged (drift −0.08%), so the agent says no order is needed. The sample book above always has a SOL fix, so the script uses it.
- The sample book's positions are demo data (the card says "Demo data"); the price, the order and the Hedera receipts are live testnet.
- No Polymarket leg in this flow. Polymarket ideas show only when you ask for them.
