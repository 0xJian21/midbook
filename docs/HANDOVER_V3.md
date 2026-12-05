# Midbook v3: handover for Claude Code (feedback on v2)

Base: merge **#65** first (it contains all of v2), then branch v3 from main. Submission is due **1:00 AM MYT Mon Dec 7**.
Same rules as before: small commits, CI green, one PR per track with 1440 and 390 screenshots, don't merge without Jian, testnet only, M6 caps, no new API keys or paid services.
References: `design/references/` from the v2 zip, plus `references/footer-desk-swart.png` (in this zip), https://air-agents.vercel.app (app UI feel), https://desk-swart.vercel.app (footer and section feel; be inspired, don't copy), and Kompose https://x.com/GabiDev98/status/2122748785302356123 (drag-and-drop strategy canvas).

## Decisions already made
- **Wording:** keep the "one-time key" idea, but word it "single-use approval" wherever the per-move wallet key isn't built. Don't claim what isn't there.
- **Login:** wallet login with wagmi or RainbowKit (MetaMask plus injected wallets), signing a nonce to start a session. No DB: chats and portfolio clusters are stored in localStorage keyed by wallet address. Use demo mode when no wallet is connected. Privy only if Jian adds an app ID later (it needs an account and key, so leave it out for now).
- **"Hedge in prediction market"** is the public name for the perp + Polymarket hedge.
- **Basic hedge rules move to Settings, under "Permissions":** caps, allowed coins, drift threshold and approval mode, all editable.

## Track A: Landing polish (Jian likes v2, these are refinements)
1. Header: logo on the left, a single "Try Midbook" button on the right, nothing else.
2. Hero: narrower text column with the copy on the left and the orbit and mascot on the right, like the GaoShan X post. Remove the "Hyperliquid first" line.
3. Add an **integrations strip** with real logos: Hyperliquid, Uniswap, Hedera, ENS, Polymarket, Telegram, x402/MCP.
4. Scroll snaps section by section (smooth, respects prefers-reduced-motion).
5. **01 Connect:** cleaner, with an animation of connecting (wallet button, then a signature, then venue chips lighting up one by one).
6. **02 Ask:** an AI-response animation (typing or thinking with the mascot, then the answer card expands, then a hint for the next step).
7. **News as a headline selling point:** its own section, showing a news card attached to chat, the agent citing it, and the intent "why" quoting it. Use Kompose's style.
8. **Hedge in prediction market** section with the same polished UI as the app page (Track D).
9. Footer like desk-swart (see png): logo plus "Born at ETHGlobal Agentic Markets 2026", nav links, a "Built by" column (0xJian21) and a "Built on" column with sponsor logos, and a small testnet/not-audited line. Use our own layout and copy.

## Track B: App shell (more premium, air-agents feel)
1. The left sidebar collapses to icons.
2. A right panel opens from a button above the chat, with tabs for **News** and **Polymarket**. Items can be dragged into the chat or onto the strategy canvas.
3. The **mascot above the chat is interactive**: it follows the cursor, has thinking, happy and alert states tied to the agent state, and reacts when clicked.
4. Plugins become a **modal like Claude's settings**: a list on the left and details on the right, with the real logo, status, a setup example ("how to connect": steps plus a sample config), a Test button and an "Add connector" option.
5. Strategies also open in a modal. Picking one from the list shows how it runs (a step diagram, inputs, the approval point) with a UI explanation, plus "Use in chat".
6. Settings has a new Permissions section (see decisions).

## Track C: Portfolio v2 (important)
1. Make it like Jupiter's portfolio: total value, then filters by **platform type (Perps DEX / Spot DEX / Lending / Prediction / Wallet)** and by venue, then positions grouped by platform.
2. **Wallet clusters:** add more addresses (EVM, ENS names, HL), name the cluster, and tick which ones count.
3. **Link map** (the centrepiece, Kompose style): a node graph or bubble map of wallets, then venues, then positions, with bubbles sized by value. Drag a spot position onto a perp or Polymarket node to **link them as a hedge pair**, and it shows net exposure and drift. Items dragged from the right panel (a news story or a Polymarket market) attach as context. Use React Flow or similar (free, no key).
4. **AI analysis:** an "Analyse portfolio" button that gives a summary (concentration, unhedged exposure, drift, funding cost) with suggested intents you can accept, reject or adjust.

## Track D: Prediction market page ("Hedge in prediction market")
1. Its own page in the app. A BTC-first market view with simple **Long / Short** (HL testnet perp) next to related questions like "Will BTC hit $X in December?" (Polymarket live odds).
2. Pick a perp side plus an outcome and it shows the combined payoff chart, max loss, and when the hedge pays. Keep it fun and direct.
3. The perp leg goes through the normal intent, single-use approval and testnet execute. The Polymarket leg stays preview only.
4. The same UI is reused in the landing section (Track A8).

## Track E: Cleanup
- Fix CLAUDE.md "Status: Phase 0", the README, DEMO_SCRIPT (with the new flow: landing, connect, ask plus news, portfolio link map, prediction hedge, approve), HANDOVER, and the submission audit.

## Priority (about 10 hours left)
B (shell, plugins and right panel) → C (portfolio and link map) → D → A → E. If time is short, cut the Strategies modal detail and the mascot interactivity first. Record the video by about 10 PM MYT, leaving a buffer.

## Prompts to paste
**Start:** "Merge state check: confirm #65 is merged to main (if not, stop and tell me). Read HANDOVER_V3.md and the references, then give me a short plan for Tracks A–E in the listed priority. Don't change code yet."
**Per track:** "Do Track X from HANDOVER_V3.md. Check against the references, small commits, CI green, open a PR with 1440 and 390 screenshots, don't merge."
**Verify:** "Run the full tests and smoke checks on the PR build, and list anything that doesn't match Track X."
