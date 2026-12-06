# Midbook v4: handover for Claude Code (Jian's feedback on v3)

Deadline: **1:00 AM MYT Mon Dec 7, 2026**. Feature freeze 6 PM MYT Sun Dec 6, record 9 PM MYT Sun Dec 6.
Screenshots are in `references/` (numbered, cited below as [01] and so on). Rules unchanged: one PR per track, CI green, 1440 and 390 screenshots, don't merge without Jian.

## 0. Ground rules for v4 (read first)
- **"Live, not demo."** Every number on screen comes from a real source: HL mainnet info API (read), Polymarket Gamma/CLOB (read), Uniswap v3 subgraph/quoter (read), DexScreener or CoinGecko for trending tokens (read), RSS/news (read), and the user's real wallet. **Execution stays on HL testnet** behind M6 caps and single-use approval, and mainnet stays blocked in code. Remove every "EXAMPLE", "PREVIEW" and "demo data" label from the main flows. Where something is testnet, show one small "Testnet" chip, nothing more.
- **Remove dev-speak:** "not configured", "Test" buttons, "Hyperliquid is the first connector…" lines, "option B/C" notes and connector status text. Connectors show **Installed / Connect / Active toggle**, nothing else.
- **No wallet addresses shown anywhere in the UI.** Use ENS name, a nickname, or "Wallet 1".
- **Keys Jian will provide:** `OPENROUTER_API_KEY` and `PRIVY_APP_ID`. Build against env vars now. Once he provides them, run a full end-to-end verification (login, chat, LLM answer, intent, approval, testnet fill, HCS receipt) and report it.

## Track 1: Landing v4
Structure: full-page sections with **scroll-snap** (each section fills the viewport, and the wheel or a swipe moves exactly one section). Dot nav on the right stays.

**S1 Hero, matching [01] exactly in layout.** Dark grain background with the orbit and mascot as the centre art. **Left:** small "New" pill, a 2–3 line headline (smaller than now), one short subline, one "Try Midbook" button. **Right:** 3 stacked key features as stat-style items, e.g. "Every venue, one chat", "Nothing moves without your yes", "Hedge with prediction markets". **Bottom strip:** real partner logos, Hyperliquid (∞ style mark), Uniswap (unicorn), Hedera, ENS, Polymarket. **Remove Telegram, x402 and MCP from the strip.** Orbit chips use the same real logo images.

**S2 Connect.** Left is one line ("Connect your wallets and venues"). Right is an animated mock of the app's connect flow, with a fake cursor that clicks: (1) "Sign in, no gas", then a wallet signs, then (2) "Watch-only" added, shown as a nickname with no address, then the venue logos toggle Active one by one. Keep it simple, no paragraphs.

**S3 Ask.** The right side plays a real chat sequence: user message, then **mascot thinking/loading for about 1.5 s**, then tool cards appear one by one ("Reading HL positions…", "Checking funding…"), and only **when everything has loaded** does the answer expand in. Then the **approval step shows what happens:** an intent card listing the action (Sell 0.10 ETH-PERP), the **permission it uses** (Permission: Hedge drift ≤ $500/order, from Settings), and "New session key, single use, expires in 10 min". Then Approve, then filled, then a Hedera receipt chip.

**S4 News.** Use the [04] layout but with **real article images** (og:image thumbnails) on each news card. Left/right layout like the other sections. Multiple articles attached as chips on top of the chat input.

**S5 Signals, the important demo section. Redesign [05].** Remove all "Preview" labels. Show a live mini dashboard: the BTC/ETH price (HL), 3–4 Polymarket markets with odds (e.g. "BTC above $X on Dec 31"), related news with images, and the agent's suggestion with an **estimated PnL** ("+$1xx if BTC < $X"). Present it as the attachments row above a chat input, the same pattern as in the app.

**S6 Hedge a perp with a prediction market (reinvented).** An interactive calculator: current BTC price and Polymarket odds. The user picks **Perp Long/Short + Poly YES/NO**, enters a size, and a payoff chart shows the **profit zone (price range where combined PnL > 0)**, breakeven(s) and max loss, with estimated PnL at the entered size. Add an "Open on Polymarket" link that deep-links to that market. An animation on the click shows both legs being placed and the profit band lighting up.

**S7 Trust**, full-viewport (currently cut off [06]): 4 items, single-use approval, never your keys, can't withdraw, caps. Then the **footer only**.

**Footer.** Much simpler than [07]: logo plus "Born at ETHGlobal Agentic Markets 2026", 3 links, "Built on" with 5 logos (HL, Uniswap, Hedera, ENS, Polymarket). One line of small print. Use [13] for spacing, don't copy it.

## Track 2: App, chat-first with a Kompose-style signals panel
1. **Login is required before chatting:** Privy (email + wallet) behind `PRIVY_APP_ID`, falling back to wagmi wallet sign-in if the key is missing. Chats are stored per user (localStorage keyed by Privy user id for now, no DB).
2. **The LLM is OpenRouter**, so answers actually respond to what the user asks. A server-side `/api/chat` streams from OpenRouter with tool calls: `get_positions`, `get_funding`, `get_polymarket`, `get_news`, `quote_uniswap`, `resolve_ens`, `draft_intent`, `hedge_calculator`. The model is set by env (`OPENROUTER_MODEL`, cheap default). Add rate limits and a per-session token cap.
3. **Right panel like Kompose [08]:** a "Signals" feed with search, filter tabs (All / News / Predictions / X-style posts / Tokens), and an infinite-scroll feed of cards with images. Each card has a "+" or tick: **multi-select**, and selected cards attach as chips above the chat input. Add an "Analyse my portfolio" button that loads news and markets related to the user's holdings.
4. **Below the empty-chat input:** "From today's news" suggested prompts, plus a **Trending tokens** row with sparklines (like [08] Markets). Remove the "Hyperliquid is the first connector…" line.
5. **Hedge tool inside chat:** the "Hedge in prediction market" standalone page is removed. Instead a `hedge_calculator` tool renders the S6 calculator inline in chat. It's editable, with a "Show me" button that opens the animated explainer in a modal.
6. Loading states everywhere: mascot thinking, then sequential tool cards, then the answer.

## Track 3: Settings, Plugins and Strategies as one modal (Claude-style [02])
- **One modal** with a left nav: Account, Permissions, Plugins, Strategies, Billing, Appearance. Switching happens inside the modal. Opened from the sidebar's bottom account menu.
- **Plugins** look like [02] (an Active list and a Not active list with Connect, filter tabs Connectors/Skills, search). Clicking a venue opens a **connect flow like Origami [03]**: venue logo tabs across the top, left side for the account name and Connect Wallet, right side numbered steps with mini screenshots. Cover HL, Uniswap, Hedera, ENS, Polymarket and News, plus greyed "coming soon" venues (Lighter, Aster, Paradex, Bybit).
- **Permissions** replaces the basic-hedge page: per-action caps, allowed coins, drift threshold, approval mode (always ask / auto within caps on testnet), and the active session keys list with revoke.
- **Strategies:** pick a strategy, and it shows an animated step diagram of how it runs (inputs, then checks, then the approval point, then the execute), plus "Use in chat".

## Track 4: Portfolio, DeBank/Jupiter style [09][10][11]
- **Overview:** net worth with a chart, a breakdown bar by **Category (Holdings / Lending / Liquidity / Perps / Predictions)** and by Platform, Top holdings, Gainers and losers, Insights and a News side column.
- **Positions:** grouped tables per category, as in [10][11] (Holdings, Lending with supplied/borrowed/health, Liquidity with range/fees, Perps with size/PnL/liq price, Predictions).
- **Data:** HL info API (perps and spot), EVM balances, Uniswap v3 LP positions (subgraph), Aave/lending through the public API or subgraph, Polymarket positions by address. All are read-only and keyless where possible.
- **Wallet clusters:** add multiple addresses (or ENS) into a named cluster and toggle which count. Addresses are hidden after adding (show nickname or ENS).
- **Link map (the centrepiece):** a React Flow canvas showing wallets, then venues, then positions as bubbles sized by value. The user drags spot onto perp (or onto a Poly market) to link a hedge pair. **"Auto-link" button:** the AI reads positions, pairs offsetting exposure (e.g. spot ETH vs ETH-PERP short, lending collateral vs perp) and shows hedge ratio and drift per pair. Unhedged exposure is highlighted. Signals-panel items can be dragged onto a pair as context.
- **"Analyse" button:** the LLM summary (concentration, unhedged, funding cost, liquidation risk) with suggested intents to Approve, Adjust or Reject.
- Move the audit log [12] out of Portfolio and into an "Activity" tab.

## Track 5: Uniswap page (hedge LP and margin)
- Show the user's v3 LP positions: range, in-range status, fees, and IL vs HODL.
- Show **delta of the LP** and suggest a perp hedge size on HL to neutralise it, with a slider for hedge %.
- **Spot-margin loop:** borrow on lending, buy spot, short perp. Show the liquidation price on both legs, health factor, and net funding/borrow APY. Warn as liquidation gets near.
- "Hedge it" creates an intent (testnet perp leg). LP and borrow actions are shown as steps for the user to do (no execution).

## Track 6: Hedera, used meaningfully
- **Per-intent receipts:** each intent, approval and fill is hashed, and the hash is posted to HCS topic 0.0.11719294. The intent card shows "Receipt on Hedera" with a **Verify button** that fetches the mirror node message and checks the hash matches the local record (green tick).
- **Agent ledger:** a session's whole decision trail (news cited, markets read, permission used) is anchored as one HCS message, so a judge can audit why the agent acted.
- Copy: "Every move the agent makes is provable on Hedera."

## Track 7: ENS (we only resolve names today)
- Resolve ENS for wallets everywhere (replacing addresses).
- **Agent identity:** register a Sepolia ENS subname for the agent (e.g. `agent.midbook.eth` or similar on Sepolia testnet) with text records (`description`, `url`, `hedera-topic`, `permissions`). Show it in the app header and the receipts. Testnet only, using testnet ETH. Ask Jian before using any mainnet ETH.

## Priority
2 (chat+LLM+signals) → 4 (portfolio+link map) → 1 (landing) → 3 (modal) → 6 → 5 → 7. Cut 7, then 5, if it slips past freeze.

## Prompts
**Start:** "Read HANDOVER_V4.md and every image in references/. Check the live app and current main. List anything ambiguous as questions with your proposed default, then give a plan in the listed priority. Don't change code yet."
**Per track:** "Do Track N from HANDOVER_V4.md. Match the referenced screenshots, use only live data, small commits, CI green, open a PR with 1440 and 390 screenshots, don't merge."
**After keys:** "OPENROUTER_API_KEY and PRIVY_APP_ID are set. Verify end to end on the deployed build: login, chat, LLM tool calls, intent, approval, testnet fill, Hedera receipt verify. Report each step with a screenshot."
