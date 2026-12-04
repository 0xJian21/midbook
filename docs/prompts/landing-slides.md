# Landing copy fix and pitch slides (branch `landing-slides`)

Claude Code prompt, verbatim apart from local paths.

You work in the Midbook repo, in the git worktree for branch `landing-slides` (based on origin/main). Work ONLY in that directory.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, README.md, src/Landing.tsx, src/App.tsx (routing), e2e/landing.spec.ts and src/lib/policy/. Midbook is an ETHGlobal "Agentic Markets" hackathon entry (deadline Dec 7 01:00 MYT). The demo video is recorded from the hosted site soon, so this is judge-facing. Use the frontend-design / impeccable skill guidance if available, but keep the existing visual style and components (Tailwind, shadcn/ui, Lucide, Motion).

Two deliverables, separate commits:
1. Landing copy is stale: the security paragraph and footer say "Today Midbook is read-only and holds no keys" / "Phase 1 is read-only", but M7 can now execute ONE human-approved, M6-capped IOC order on Hyperliquid TESTNET via the box's testnet API wallet (option B demo signer; option C per-intent wallet-approved key not built; mainnet blocked in code; the public deploy leaves the signer key unset). Rewrite those lines so every claim is literally true of the code (read server/execute/ and the policy module before writing numbers), and update e2e/landing.spec.ts accordingly.
2. A pitch slide deck as a new route `/slides` in the app (React, no new dependencies): about 8-10 full-viewport slides for the video and judges: problem (basis trade hedges silently break), user, what Midbook does (watch hedge groups: drift, funding, liquidation distance; Explain; intents; human approval; caps), the loop (paste address → Explain → intent → approve → testnet execute → Hedera HCS audit), security model (no standing trade key goal, per-order $500 / per-day $2,000 caps, allowlist, prompt-injection hardening, testnet only, honest limits: option B now, option C next), sponsor integrations (Hedera HCS topic 0.0.11719294 with HashScan link, Uniswap v3 quote read-only for ETH, ENS names read-only, Hyperliquid info API + testnet exchange, MCP + x402 402 challenge with no settlement), surfaces (web console, Telegram bot, MCP), what's next, and a closing slide with links to `/` and `/app?demo=1`. Keyboard navigation (arrows/space, Home/End), a slide counter, URL hash per slide (#3) so a slide can be linked, and it must look good at 1920x1080 and 1440x900 and still be usable at 390 wide (no horizontal overflow). Add a discreet link to /slides from the landing page. Every claim must be true of the code today: no quantum-proof, AI-proof or mainnet claims; label testnet. Playwright e2e for /slides (renders, keyboard nav changes slide, hash works, no overflow at 1440 and 390). Take screenshots with Playwright to a scratch dir outside the repo and LOOK at them to check the design before finishing.
Add AI_ATTRIBUTION.md rows for every new file and a prompt file under docs/prompts/ for this task (with its row). Update README briefly to mention /slides.

Rules:
- Simple code, no speculative abstractions. Small focused commits, one logical change each.
- Commit as 0xJian21. No trailers of any kind.
- Never read or print env values; there is no .env.
- Verify: pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && CI=1 PW_PORT=5203 pnpm test. `git checkout -- docs/screenshots` unless intended.
- Push, open a PR against main. Body: summary, test plan, screenshot paths. No session links. Do NOT merge.
- Final report: PR URL, what changed, exact test counts, screenshot paths.
