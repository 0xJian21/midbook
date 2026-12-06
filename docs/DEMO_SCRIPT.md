# Midbook demo script (3 to 3.5 minutes)

Read in your own voice. Each row is what you say, then what you click. Timings are targets.
Live URL: `cat ~/dev/midbook-wt/run/url.txt` (check `/api/health` shows the commit you expect).
Testnet only; caps $500 per order, $2,000 per day.

## Pre-record checklist (10 minutes before)

1. **URL is up and current.** `curl -s $URL/api/health` returns `{"ok":true,"commit":"…"}`. If you get a Cloudflare
   error page, wait 30 s; if `Tunnel not found` persists, run `restart-tunnels.sh` then `redeploy.sh origin/v6-demo`
   (the URL changes).
2. **Warm up.** Open the landing, then `/app/portfolio` and `/app/lp` once in a **private window** (signed out). That
   warms the demo wallet's Net PnL (cold about 15 s, then cached an hour) and the LP reads. Keep that window open.
3. **Privy loaded.** In your normal window open `/app` and sign in. Wait until the sidebar shows your account, not
   "Loading sign-in…".
4. **Testnet USDC.** The Hyperliquid testnet account behind the demo signer needs USDC for one ~$300 SOL order
   (check on app.hyperliquid-testnet.xyz with the master address). Two rehearsal fills today used about $600.
5. **Clean slate.** New chat in the signed-in window; Signals panel closed; browser zoom 100%; notifications off.
6. Don't reload a lot from the same IP right before recording: Hyperliquid rate-limits per IP.

## Beat 1: the problem and what Midbook does (0:00 to 0:40). Landing as slides

| Time | Say | Click |
|---|---|---|
| 0:00 | "If you run a basis trade on Hyperliquid, long spot and short the perp, your hedge drifts every day. Funding flips, prices move, and you find out when you're near liquidation." | Landing hero, no scroll. |
| 0:12 | "Midbook is an agent for your whole on-chain portfolio. It reads your wallets, explains what's off in plain dollars, and states every fix as an intent you approve once." | Scroll to step 01 Connect; let the cursor play. |
| 0:25 | "It never holds keys and can never withdraw. Every intent, approval and fill is written to Hedera, signed off by the agent's ENS name." | Scroll to step 04 Signals (the dollar lines). |
| 0:35 | "Here's the real thing." | Switch to the private window. |

## Beat 2: live demo (0:40 to 2:45)

| Time | Say | Click |
|---|---|---|
| 0:40 | "Signed out, Midbook opens on a real public Hyperliquid trader, read-only: spot HYPE and Bitcoin, hedged with perp shorts." | Private window: **Portfolio**. Point at the Demo wallet banner. |
| 0:50 | "About $330k, and Net PnL from funding minus fees, live. Positions, the link map, every audit event. Your own wallet is one click, no keys." | Tabs **Positions**, **Link map**, back to **Overview**; point at **Link your wallet**. |
| 1:05 | "Now the agent, signed in. I'll load the sample book, which has a SOL hedge that drifted." | Signed-in window: **New chat**; type `show me the sample portfolio`, Enter. |
| 1:15 | "It read the positions, grouped each spot with its short, checked funding, liquidation distance and my caps, and stated a fix." | Expand **What I checked** briefly; scroll to **Intent: SOL**. |
| 1:30 | "In dollars: I hold 103 SOL. If SOL drops 10% I lose about a thousand dollars; after this order the short pays it back. Net zero. It's $300, inside my $500 cap." | Point at the four dollar lines, then **Allowed by: within caps**. |
| 1:45 | "I approve this one move. The approval is single-use." | **Approve**. |
| 1:50 | "Then one order on Hyperliquid testnet." | **Execute on testnet**, **Confirm**. Wait for "Filled … on testnet, order …". |
| 2:00 | "Filled. The receipt: intent, approval and fill, each a message on Hedera, signed off by midbook.eth. Verify re-reads them from the public mirror." | Wait 5 s, click **Verify**; then **HashScan** if time. |
| 2:15 | "Uniswap LPs are long ETH too. Midbook reads the LP on-chain, shorts that ETH on Hyperliquid so it stays delta-neutral, and you keep the fees." | Private window: **LP and margin**; point at the four lines and the bars. |
| 2:30 | "And the agent's identity. midbook.eth on Sepolia, resolved live; its text records are its agent card: what it does, its Hedera topic, what it's allowed to do." | Signed-in window: **Settings and account → Settings**, **Agent**. |

If Execute fails on stage, say "testnet is slow, here's one from earlier" and open the rehearsal chat with a fill.

## Beat 3: what's next (2:45 to 3:15)

| Time | Say | Click |
|---|---|---|
| 2:45 | "Hyperliquid for positions and execution, Uniswap for LP reads, Hedera for the audit trail, ENS for the agent's identity." | Settings → **Plugins**. |
| 2:55 | "Next, every user gets a subname like alice.midbook.eth as their agent's ID, and those records list the agent in an agent marketplace. Polymarket hedges are in the calculator today; placing them in-app comes next." | Stay on Plugins. |
| 3:10 | "Midbook. An agent for your whole on-chain portfolio. Thanks." | End on the landing hero. |

## Notes

- No Hedera DeFi action in this demo: Hedera is the audit trail (see docs/PRIZES.md for what a DeFi action would take).
- The sample book's positions are demo data (the card says "Demo data"); the price, the order and the Hedera receipts
  are live testnet.
- "hedge my BTC" works on your own signed-in book when it holds BTC spot that drifted or has no short; the public
  demo wallet's BTC is already hedged, so the agent says no order is needed.
- If the ENS records are not published yet, the Agent card says "Not set on the name yet" for each; say "the records
  go live tonight" or publish them first (docs/ENS_RECORDS.md).
