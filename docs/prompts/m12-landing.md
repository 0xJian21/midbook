You are implementing milestone M12 part 1 (the landing page only) for Midbook, an ETHGlobal Agentic Markets hackathon project. You are in a git worktree at /workspace/midbook-landing on branch `m12-landing` (from origin/main, 97dcca4, which already includes merged M2). Commit your own work with git in small commits (4 to 8). Never push, never touch the remote, never switch to or commit on main, never set or use any API key or token. Stay inside /workspace/midbook-landing: do not read, write, or run commands in /workspace/midbook, /workspace/midbook-m6, or any other Midbook folder.

Git identity is already configured locally (0xJian21). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish. Do not push.

Read CLAUDE.md, docs/SPEC.md (problem, core concepts, security model), docs/PLAN.md (M12), src/App.tsx, src/index.css, e2e/smoke.spec.ts, playwright.config.ts, package.json and AI_ATTRIBUTION.md first and follow their rules. Simple code, subtract before adding, no speculative abstractions, fix root causes.

Write everything fresh. Hackathon rules forbid copying pre-event code or assets. Do not open, read, or copy from /workspace/midbook-landing-v10-do-not-use, /workspace/midbook-brand-kit, /workspace/midbook-proto, or any midbook-landing-src* / midbook-proto* / brand-kit folder. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode. This is a UI page, not wallet or spend code.

## What to build

Replace the placeholder at `/` with a real landing page that explains the product on one short page.

Pitch (must appear in the hero, exact wording so existing tests stay green): "An agent for your whole on-chain portfolio".

Cover, in this order:
1. Hero: product name Midbook, the pitch, a short supporting line, and a primary CTA to `/app`.
2. The hedge-group problem from SPEC: a solo HL basis trader (spot long + perp short) has the hedge silently break — drift between spot and perp, funding flipping, liquidation distance getting tight. Tools show positions per account, not per hedge.
3. The flow: read, explain, draft, and approve (the human approves; this page must not imply the agent trades on its own by default).
4. The security story, in a clearly headed section a test can find (e.g. a heading whose name includes "Security"): a trade-only, revocable Hyperliquid agent wallet (never withdraw or transfer; one-tap revoke; the user's main key never touches Midbook); spend caps and a venue/market allowlist; anything over the cap waits for explicit human approval in Telegram or the console; fail closed; prompt-injection hardening (chat and tool results are data, not instructions; tool allowlist; refuse key/seed requests; freeze on unexpected permission requests). Make NO quantum-resistant, quantum-proof, or AI-proof claims. Do not add the later "keys and quantum" note or a demo video; those are a later part of M12.

CTA: keep a link whose accessible name is exactly "Open console" and whose target is `/app`, so e2e/smoke.spec.ts stays green. Style it as the primary button (shadcn Button with asChild around the React Router Link is fine). There must also still be a heading whose accessible name is "Midbook" (the existing smoke test looks for that).

## Design

- From scratch. Use Tailwind and the existing shadcn tokens/components (Button is already in the repo; add others with `pnpm exec shadcn add ...` only if you truly need them). Lucide icons are fine. Do not add new animation libraries, Motion, Sonner, Recharts, or any new heavy dependencies. Do not add heavy images, photos, or large SVGs; the existing favicon is enough. Subtle CSS using tokens already in src/index.css is fine.
- A clean dark or neutral look is the default: put `className="dark"` on the landing page root (the shadcn `.dark` tokens already exist) so `/app` stays on the current light theme. Do not change the console.
- Keep it responsive and compact. On a 1280x800 desktop viewport the hero (name, pitch, CTA) should sit above the fold. The whole page should stay short — one scroll, not a long marketing site. At 390px width, no horizontal overflow, readable type, and a usable CTA. Good contrast on dark backgrounds. Clear typographic hierarchy. Tight, concrete copy; no fluff, no invented metrics, no fake testimonials, no "quantum" or "AI-proof" language.
- If you hit a real design question that would change the product's look in a big way, pick a sensible default and list the question in your final message for Iris. Do not stall.

Suggested structure (you may refine): extract `src/Landing.tsx` and keep `src/App.tsx` as the router. Use semantic landmarks (header, main, sections with headings, footer). Add stable `data-testid`s: `hero`, `cta-app`, `problem`, `flow`, `security`.

## Tests

Add Playwright coverage in a new file such as `e2e/landing.spec.ts`:
- One test at desktop 1280x800: the hero shows the pitch text, the CTA link to `/app` is visible (and clickable through to `/app` or has href/to `/app`), and the security section renders (heading plus at least the trade-only / caps / approval / injection ideas).
- One test at a 390px-wide viewport (e.g. 390x844): the same three things render, and the document element is not horizontally overflowing (`scrollWidth <= clientWidth`).
Do not add a committed Playwright project that would change CI's browser matrix; set the viewport in the tests. Leave playwright.config.ts on port 5173 for CI. If you start a manual dev server, use port 5190 (not 5173/5174/5179/5199) and stop it when done.

Existing tests must stay green, including e2e/smoke.spec.ts (heading "Midbook", pitch text, link "Open console" to /app, and the /app console assertions).

## Docs, attribution, finish

- First commit: create `docs/prompts/m12-landing.md` containing this prompt verbatim, plus an AI_ATTRIBUTION row for it.
- One AI_ATTRIBUTION.md row per new file (path, author "Claude Code", notes), added in the same commit as the file, plus a "Prompts used" pointer to docs/prompts/m12-landing.md in the same style as the existing m2 row. If you edit an existing file in a substantial way (App.tsx, smoke.spec.ts, CLAUDE.md, PLAN.md, README.md), add or extend a row.
- docs/PLAN.md M12: add a Status line in the same style as M1/M2 (implemented on branch `m12-landing`, part 1 — the page only; demo video and the keys/quantum note are not in this PR; awaiting review and merge, not yet accepted).
- Update the CLAUDE.md line that says the `/` landing is a placeholder, and optionally the README Status line, so they are no longer wrong.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, and `pnpm test` (unit + Playwright) and fix everything. Report the vitest and Playwright test counts in your final message.
- Final git state: clean working tree, all work committed, 4 to 8 small commits, author and committer 0xJian21, no Co-Authored-By trailers. Print `git log --format='%h %an <%ae> | %cn <%ce> | %s' origin/main..HEAD` at the end.
- Final message: files created, test counts, design defaults you picked, any questions for Iris, and anything unproven.
