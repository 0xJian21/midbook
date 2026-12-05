# Track 1: Landing v2 (task summary)

Summary of the orchestrator's prompt for HANDOVER_V2 Track 1, run in the worktree for branch `track1-landing` (based on `track2-console`, which holds `design/` and the mascot favicon).

Read first: CLAUDE.md, docs/SPEC.md, docs/HANDOVER_V2.md (Positioning and Track 1), design/README.md, the brand kit README and tokens, the brand sheets and mascot SVGs, and the references (GaoShan orbit frames, Kompose orbit hero, the earlier console design). Use the `impeccable` design skill.

Task:
- Hero: the orbit design. The idle mascot big at the centre (ship a copy under `src/assets`), concentric rings with venue chips orbiting slowly: HL, UNI, HBAR, POLY, ENS and "+ DEX". Monogram or Lucide chips, no third-party logo files. Respect `prefers-reduced-motion`. Headline "An agent for your whole on-chain portfolio." and one line about connecting wallets and venues and approving every action. CTAs "Open the console" (`/app`) and "Try demo" (`/app?demo=1`).
- Five visual sections, one line of copy each plus a real UI snippet or animated mock styled like the console: (1) connect wallets and venues (connector grid, Hyperliquid first and live, Polymarket and News preview); (2) ask in plain words, the agent explains PnL and drift (chat bubble and collapsible "What I checked" tool cards); (3) intent card, single-use approval, testnet result and Hedera audit (caps $500 per order and $2,000 per day, testnet only, HashScan); (4) signals: news and Polymarket trends turned into suggestions, marked preview; (5) perp plus prediction-market hedge with a small payoff chart, the Polymarket leg preview only. Then a compact trust strip and a footer.
- Every claim true to the repo: option B demo signer today, option C not built. Phrase approval as a single-use, scoped, expiring approval token (SPEC, Approval token). Cut copy to about a third.
- Premium look: dark navy, grain, glow behind the mascot, scroll motion with IntersectionObserver and CSS (no new heavy dependencies), tight type scale, brand tokens. Each section readable full-screen at 1440. Keyboard navigation (PageDown, arrows, Space) and section hash anchors so Jian can present from it.
- Delete the `/slides` route, `src/Slides.tsx`, `e2e/slides.spec.ts` and links to `/slides` (keep the Console.tsx diff minimal). Mark Slides removed in AI_ATTRIBUTION.
- Tab logo: favicon done; add apple-touch-icon and theme-color, and update the title and meta description.

Done when: works at 1440x900 and 390x844 with no horizontal overflow and no console errors; Playwright covers the hero and each section; Lighthouse shows no regression against the current landing (`pnpm build && pnpm start` on port 3361, before and after); `pnpm typecheck && pnpm lint && pnpm build && pnpm test` pass (`CI=1 PW_PORT=5261`); full-page and per-section screenshots at both sizes.

Rules: small focused commits, repo-local identity, no trailers, never rebase, squash, amend or force-push; an AI_ATTRIBUTION row in the same commit as each new or AI-modified file; never read `.env`, never handle keys, no orders, no new paid services. Push the branch when done; do not open a PR or merge.
