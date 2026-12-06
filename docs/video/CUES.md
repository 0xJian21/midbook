# Video cues

Silent clips recorded with Playwright at 1920x1080 (slowMo 80 ms, visible cursor dot, real speed) on https://midbook-beige.vercel.app, Dec 6 2026.
Clips are in `docs/video/raw/` (kept out of git: 52 MB). Lines are from `docs/DEMO_SCRIPT.md`; speak each one at its timestamp, measured from the start of that clip.

Total: 4:10.2 with the intro, 3:42.4 without it.

## 01-intro.webm (27.8 s)

| At | Say |
|---|---|
| 0:00.3 | (Silent. Five slides, 5 s each. Optional: skip this clip if the video runs long.) |

## 02-landing.webm (35.7 s)

| At | Say |
|---|---|
| 0:00.3 | "If you run a basis trade on Hyperliquid, long spot and short the perp, your hedge drifts every day. Funding flips, prices move, and you find out when you're near liquidation." |
| 0:12.2 | "Midbook is an agent for your whole on-chain portfolio. It reads your wallets, explains what's off in plain dollars, and states every fix as an intent you approve once." |
| 0:25.2 | "It never holds keys and can never withdraw. Every intent, approval and fill is written to Hedera, signed off by the agent's ENS name." |
| 0:34.2 | "Here's the real thing." |

## 03-portfolio-demo.webm (30.7 s)

| At | Say |
|---|---|
| 0:00.9 | "Signed out, Midbook opens on a real public Hyperliquid trader, read-only: spot HYPE and Bitcoin, hedged with perp shorts." |
| 0:06.3 | "About $360k, and Net PnL from funding minus fees, live." |
| 0:12.5 | "Positions, the link map, every audit event." |
| 0:25.0 | "Your own wallet is one click, no keys." |

## 04-sample-portfolio-chat.webm (24.3 s)

| At | Say |
|---|---|
| 0:04.5 | "Now the agent, signed in. I'll load the sample book, which has a SOL hedge that drifted." |
| 0:13.1 | "It read the positions, grouped each spot with its short, checked funding, liquidation distance and my caps, and stated a fix." |

## 05-sol-hedge-intent-approve-fill.webm (36.6 s)

| At | Say |
|---|---|
| 0:01.4 | "In dollars: I hold 103 SOL. If SOL drops 10% I lose about a thousand dollars; after this order the short pays it back. Net zero." |
| 0:11.6 | "It's $300, inside my $500 cap." |
| 0:17.4 | "I approve this one move. The approval is single-use." |
| 0:22.7 | "Then one order on Hyperliquid testnet." |
| 0:29.2 | "Filled." (4.95 SOL at 60.4486, order 66648891709) |

## 06-hedera-receipts-verify.webm (21.3 s)

| At | Say |
|---|---|
| 0:01.4 | "The receipt: intent, approval and fill, each a message on Hedera, signed off by midbook.eth." |
| 0:08.2 | "Verify re-reads them from the public mirror." (Intent #35, Approval #36, Fill #37) |

## 07-lp-margin-hedge.webm (16.9 s)

| At | Say |
|---|---|
| 0:01.8 | "Uniswap LPs are long ETH too. Midbook reads the LP on-chain, shorts that ETH on Hyperliquid so it stays delta-neutral," |
| 0:09.5 | "and you keep the fees." |

## 08-ens-agent-card.webm (26.0 s)

| At | Say |
|---|---|
| 0:08.8 | "And the agent's identity. midbook.eth on Sepolia, resolved live;" |
| 0:14.2 | "its text records are its agent card: what it does, its Hedera topic, what it's allowed to do." |

## 09-roadmap.webm (30.9 s)

| At | Say |
|---|---|
| 0:01.3 | "Hyperliquid for positions and execution, Uniswap for LP reads, Hedera for the audit trail, ENS for the agent's identity. Next, every user gets a subname like alice.midbook.eth as their agent's ID, and those records list the agent in an agent marketplace. Polymarket hedges are in the calculator today; placing them in-app comes next." |
| 0:23.5 | "Midbook. An agent for your whole on-chain portfolio. Thanks." |

## Notes

- Scene 05 is a real Hyperliquid testnet order (about $300) on the Vercel deployment; 06 shows its Hedera receipts verified on the mirror node.
- Where a line runs longer than the gap to the next cue, hold the clip's last frame or trim the next clip's start; nothing is sped up.
