# M12 landing, Iris design calls (prompt, verbatim)

~~~~text
You are applying Iris's design calls (plus three Atlas follow-ups) to Midbook's landing page. You are in the git worktree at /workspace/midbook-landing on branch `m12-landing` (PR #5, currently at f3585a8, which already includes a Demo data HYPE card). Commit your own work with git in small, focused commits (about 3 to 6). Never push, never touch the remote, never switch to or commit on main, never set or use any API key or token. Stay inside /workspace/midbook-landing: do not read, write, or run commands in any other Midbook folder.

Git identity is already configured locally (0xJian21). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers. If a hook adds them, strip them. Do not push.

Read CLAUDE.md, src/Landing.tsx, src/index.css, src/components/ui/button.tsx, src/components/ui/badge.tsx, e2e/landing.spec.ts, e2e/smoke.spec.ts and AI_ATTRIBUTION.md first. Write everything fresh. Do not open or copy from any other landing, brand-kit or prototype folder. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Existing tests must stay green, including e2e/smoke.spec.ts (heading "Midbook", exact pitch "An agent for your whole on-chain portfolio", link named "Open console" to /app). If you start a manual dev server, use port 5190 and stop it when done. Leave playwright.config.ts on port 5173. Do not add animation libraries or heavy images.

## 1. Accent colour
Exactly one brand accent: #6E8BFF, as the Tailwind v4 @theme token `--color-accent`. Use it ONLY on: the primary CTA "Open console"; links (including the header Security jump link); focus rings; small icon tints. Everything else stays neutral.
Status colours appear only on status, always as icon + word + fill: healthy #2DD4A7, drifting #F5B841, breached #FF5A76 (tokens `--color-status-*`).
shadcn clash: `--color-accent` today is a near-gray surface. Keep the surface under a renamed token (`--color-surface-accent`), point shadcn hover-surface usages at it (or `muted`), then set `--color-accent` to #6E8BFF with a readable `--color-accent-foreground`. Document the decision in the commit message and a short AI_ATTRIBUTION note.

## 2. Logo
Inline SVG component from scratch (`src/Logo.tsx`). Wordmark "Midbook" in Inter 700 (`@fontsource/inter/700.css`, wordmark only). Mark: half-dome blob about 1.6:1, flat-ish bottom, two dark oval eyes slightly above centre, a thin horizontal level line under it with a short tick at each end, linearGradient #2DD4A7 to #6E8BFF. Mark left of the wordmark at about 1.2x cap height, 8px gap. Accessible name that makes sense as a link. If the mark does not come out clearly, fall back to wordmark-only and say so.

## 3. Header Security link
Keep it, anchored to `#security`; the security section has `id="security"`.

## 4. Demo data card, drifting
Keep the HYPE Demo data card as a drifting example: perp short 920 HYPE, drift +8.0%, amber chip with icon + word "Drifting", funding +10.95% / yr, liquidation distance 42%, spot 1,000 HYPE, visible "Demo data" badge and "Invented example, not a live account." Playwright at 1280x800 and 390px asserts exact "Demo data", "Drifting", "+8.0%", "920 HYPE".

## 5. Security copy (verbatim) and model B
Intro: "Today Midbook is read-only and holds no keys. When trading lands, you sign each move yourself: Midbook drafts it, you approve it, and your wallet signs that one transaction. There's no standing trade key, so a bug or a hostile message can't move your funds."
Replace the agent-wallet card with title "You sign every move", body "Midbook never holds a key. Your wallet connects only to sign a move you approved, one transaction at a time."
Spend caps card: approval wording "in the app or Telegram".
Model B: per-move signing, no standing trade / agent wallet. Remove every remaining agent-wallet line ("It can never withdraw or transfer.", "Your main key never touches Midbook", "Revoke it in one tap.", the softened "has no way to withdraw or transfer your funds"). Update tests; keep the no quantum / AI-proof assertions. Grep landing source and tests for `agent wallet`, `revoke`, `withdraw`, `transfer` and report leftovers.

## Atlas additions
1. Hero eyebrow, neutral styling: "For solo Hyperliquid basis traders".
2. Header logo + wordmark is a link to `/` with an accessible name; separate h1 "Midbook" stays; the header link is not a second h1.
3. Shared Playwright helper (1280x800 and 390px) asserts the audience line is visible and the logo link has href "/" and an accessible name.

## Docs and finish
AI_ATTRIBUTION.md rows for every new or substantially edited file, in the same commit. Record this prompt at docs/prompts/m12-landing-iris.md (first commit). Run typecheck, lint, build, test. Final git state clean, author and committer 0xJian21, no Co-Authored-By. Final message: files changed, logo shipped or fallback, grep leftovers, test counts, design decisions, anything unproven.
~~~~
