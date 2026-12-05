# Midbook v2: handover for Claude Code

Repo: https://github.com/0xJian21/midbook (main 7ab2692). Submission is due **1:00 AM MYT Mon Dec 7, 2026**.
Rules: small commits, keep CI green (1093 unit / 113 Playwright), one PR per track, don't merge without Jian. Testnet only, M6 caps stay ($500/order, $2,000/day), mainnet stays blocked in code. No new API keys or paid services.
Before you start: read CLAUDE.md, docs/HANDOVER.md, docs/SPEC.md, then the reference list at the bottom.

## Positioning (applies to every track)
Midbook is **an agent for your whole on-chain portfolio**, not a Hyperliquid extension.
- **Venues are connectors (plugins/MCP).** Hyperliquid is just the first one. Uniswap, Hedera/SaucerSwap, Polymarket and "+ Add connector" sit beside it, and more DEXs plug in the same way.
- **Users only connect wallets and venues.** The agent reads everything, and nothing is held.
- **One-time key per action.** When an action is needed, the agent drafts an intent and the user approves it with a single-use, scoped, expiring key or session key (we already have the single-use approval token from #33/#53). No standing keys. Make this the main trust message.

## Track 1: Landing v2 (premium, less text)
- Keep the **orbit design**: our mascot at the centre, with venue chips orbiting (HL, UNI, HBAR, POLY, + DEX). Make the mascot bigger. It's the brand mark, so use it as the favicon/tab logo too (brand kit is in the repo or `midbook-brand-kit`).
- Cut copy to about a third. Make it a hero plus 4–5 visual sections, each with one line and a real UI snippet or animated mock, not paragraphs:
  1. Connect wallets and venues (connector grid).
  2. Ask in plain words, and the agent explains PnL and drift.
  3. Intent card, then one-time key approval, then the testnet result plus Hedera audit.
  4. Signals: news sources and Polymarket trends turned into suggestions.
  5. Perp plus prediction-market hedge example.
- Make it look premium: dark navy grain, glow, motion on scroll, tight type scale. Use the impeccable UI/UX skill.
- **This landing is now the presentation.** Delete the `/slides` route and deck, and make each section readable enough to present from.
- References: GaoShan landing, Kompose, air-agents, desk-swart (links below).
- Done when: Lighthouse has no regressions, it works at 1440 and 390, it has no console errors, and Playwright covers the hero and sections.

## Track 2: Console, chat-first like Claude/ChatGPT
- **The chat agent session is the main screen.** The left sidebar has New chat, a **full chat history list** (persisted sessions, rename and delete), then Strategies, Plugins, Portfolio, and Settings and account at the bottom.
- **Remove the Overview and Slides tabs.**
- **Restore Plugins** with every connector we have (Hyperliquid, Uniswap quotes, ENS, Hedera HCS, MCP/x402, Telegram) plus the new ones (Polymarket, News). Each shows its status and has an "Add connector" option. Every one has to actually work, not just be a mock.
- Keep the existing flow inside chat: checks as collapsible Kompose-style tool cards, intent card at the live testnet price (#46), Approve or Adjust, result, and audit link.
- Reference: the GabiDev98 Kompose post https://x.com/GabiDev98/status/2122748785302356123 (inline tool cards, a result panel on the right only when there's a plan).
- Done when: a fresh session, an HL address, explain, intent, approve, testnet fill and history entry all pass in Playwright.

## Track 3: Attach news sources
- In chat, an "Attach source" button takes a URL or picks from a news feed. The agent cites it in its answer and in the intent ("why").
- Use a free, keyless source (RSS from major crypto outlets is fine). Pin sources to the session.
- Done when: an attached article shows as a source chip, and the agent's answer references it.

## Track 4: Polymarket trends to suggestions
- A read-only Polymarket connector: trending markets from the public Gamma API (no key).
- The agent suggests what to do based on the user's positions, e.g. "You're long ETH perps; the 'ETH below $X by date' market is at 22%. You could hedge with YES."
- Suggestions only. Polymarket execution is **not** wired: it's mainnet-only, so it's shown as an intent marked "preview".

## Track 5: Perp plus prediction-market hedge
- A strategy template that pairs an HL testnet perp leg with a Polymarket outcome leg as a hedge. It shows the combined payoff and drift in a small chart.
- The perp leg executes on testnet through the normal intent and one-time key flow. The Polymarket leg is preview-only, as in Track 4.

## Track 6: Cleanup and submission
- Update README, DEMO_SCRIPT (now presented from the landing, no slides), HANDOVER, and the ETHGlobal checklist (#43). Re-run the #58 audit.

## Priority if time runs short
2 (console) → 1 (landing) → 4 → 3 → 5 → 6. Record the demo video once 1 and 2 are merged.

## References
- GaoShan landing (orbit vibe): https://x.com/GaoShanZkk/status/2128040860269076676
- Kompose: https://kompose.xyz and https://x.com/GabiDev98/status/2122748785302356123
- https://air-agents.vercel.app
- https://desk-swart.vercel.app
- Claude desktop sidebar (chat history pattern), Almanak (app.almanak.co), Kamino new UI (app.kamino.finance)

## Prompts to paste
**Start:** "Read CLAUDE.md, docs/HANDOVER.md, docs/SPEC.md and HANDOVER_V2.md. Confirm the state with git log and gh pr list, then give me a short plan for Tracks 1–6 in the priority order listed. Don't change code yet."
**Per track:** "Do Track N from HANDOVER_V2.md. Check against the references, small commits, keep CI green, open a PR with 1440 and 390 screenshots, don't merge."
**Verify:** "Run the full test suite and the DEPLOY.md smoke checks against the PR build, and list anything that doesn't match Track N's 'done when'."
