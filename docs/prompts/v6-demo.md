# v6 demo task prompt (Jian, Dec 6 2026, ~18:45 MYT), summarised

Branch from main (77ea3c8, after #78 and #79), one PR, CI green, don't merge. P0, then P1, then P2; say where it
stopped. Screenshots at 1440 and 390 in docs/screenshots/v6/. Testnet only, M6 caps ($500/order, $2,000/day). No
new API keys or credit spend without asking. No AI voiceover. Finish with `redeploy.sh <branch>`.

- P0: Portfolio opens on a public demo wallet with Link your wallet, Net PnL cached; "hedge my BTC" end to end
  (positions, intent in dollars, caps, Approve, testnet fill, Hedera Verified); the hedge demo is Hyperliquid only
  with plain-dollar P&L; both strategies run in chat; a token click attaches to the composer; Settings as one clean
  pattern; LP & Margin explained in dollars with a small animation, auto-select a book with an LP, no empty margin
  card; QA: the agent ENS text overlapping Signals, a stray scroll arrow, default coins BTC/ETH/SOL/HYPE, reserve the
  ENS chip's space, no blank /app on first load.
- P1: a resizable, collapsible Signals panel without the long skeleton; measure and fix load times (landing, /app,
  portfolio, LP, settings, Privy); Uniswap pending list; ENS check and subname/marketplace roadmap.
- P2: docs/WALLET_DATA_COMPARE.md, docs/PRIZES.md, docs/DEMO_SCRIPT.md, a silent HyperFrames motion intro in
  docs/video/, and a repo check of README, spec, prompt and plan files against ETHGlobal AI attribution rules.
