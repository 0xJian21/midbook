# Midbook final run: shared rules

You are working in the git worktree `/workspace/mb-final-handover` (branch `final-handover`, based on the latest origin/main `6ad4a2d`) of the Midbook repo: a Vite/React/TS console plus a node:http prod server (`pnpm build && pnpm start`), built for ETHGlobal Agentic Markets. Submission is due 1:00 AM MYT (UTC+8) on Dec 7, 2026. Read CLAUDE.md first and respect it. Read docs/PLAN.md, docs/SPEC.md, README.md and docs/DEPLOY.md as needed.

Rules:
- First commit: this prompt is already saved at `docs/prompts/final-handover.md` (uncommitted). Commit it together with one new row in AI_ATTRIBUTION.md, following the existing table format (Author: `Claude Code (Sonnet), prompted by Talos (Grok Bot)`). At the end, update that row's Path list to match what you changed.
- Commit as 0xJian21 (git config is already set in this worktree). Make small commits. Add no Co-Authored-By or other trailers. Never push, never touch main, never rebase, amend or force anything. Do not use gh or any network git command.
- Never read, print, echo or set secret values. Refer to env vars by NAME only. Never commit .env files. Testnet or mocked only. Never mainnet. Never place real or testnet orders. Never touch real keys. No new paid services or API keys. No quantum-proof or AI-proof claims.
- Quality bar: small, readable diffs that follow existing patterns and style; test behavior, not implementation; no redesigns; no dead code; no speculative abstractions.
- Done means local CI on a fresh clone passes with the exact ci.yml sequence:
  `rm -rf /tmp/mbci-handover && git clone -q /workspace/mb-final-handover /tmp/mbci-handover && cd /tmp/mbci-handover && git checkout -q final-handover && pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && pnpm test`
  Fix until it's green. Commit before you clone.
- UI changes: take 1 or 2 Playwright screenshots of the real running app (1440 wide and 390 wide), on a free port, and save them to `/workspace/midbook-final-shots/handover-*.png`. No long walks. Stop any server you started.
- Write `/workspace/midbook-final-logs/handover/status.md` early and keep it current. Line 1 is `DONE` or `PARTIAL`, followed by the exact resume point: what's finished, what's left, and the next step. A hard stop at the usage limit must leave an accurate resume point. Commit work in progress often.
- At the end, write `/workspace/midbook-final-logs/handover/pr-title.txt` (one line) and `/workspace/midbook-final-logs/handover/pr-body.md` (summary, what changed, how it was verified, screenshot paths, follow-ups; no secrets). Then print a short finish report.


## Task: HANDOVER (docs only)

After tonight, Jian carries on alone. Produce the following.

(a) Issue drafts, one file per item at `/workspace/midbook-final-logs/handover/issues/<key>.md`. Line 1 is `# <title>`. The rest is a Markdown body: context, current state, acceptance criteria, files to touch, how to verify, and a ready-to-paste Claude Code prompt in a fenced block. Do not cite other new issues by number; refer to them by title. Use these keys, in this priority order:
1. `hardening`: finish and merge PR #33 (branch m7-hardening, head 57af878, hosted CI green). It adds a server-held approval token for /api/audit 'approved', plus a per-IP rate limit and same-origin allowlist on /api/execute. Read `/workspace/midbook-m7-hardening-logs/interrogate.md`: findings 1 and 2 are fixed; findings 3 (intent-id squatting) and 4 (lost/expired token strands the intent) are still open, both Low. Atlas or Jian gate and merge it.
2. `deploy`: deploy prep per docs/DEPLOY.md (systemd or pm2 unit, nginx with MIDBOOK_TRUST_PROXY=1, env template with names only; a separate PR in this run prepares these), then the actual VPS deploy, which Jian does by hand, plus a smoke-test checklist.
3. `feedback`: fixes from the 4:28 PM MYT Dec 4 testnet run. Known: the intent card preview size uses the demo mark price, while execution fills at the live price. Read `/workspace/midbook-m7-logs/` (live.txt, m7-merge-prod.md, pr-body.md, interrogate.md) and `/workspace/midbook-bot-logs/` for anything else that run surfaced, and list each item.
4. `landing`: landing page sections or slides covering what Midbook is; the loop (paste an address, explain, intent, testnet sign, result); the safety caps ($500 per order, $2,000 per day, testnet only); and the Hedera HCS audit trail. Follow the existing style, no redesign.
5. `demo-video`: script per docs/DEMO_SCRIPT.md, a recording checklist, and the upload.
6. `submission`: the ETHGlobal Agentic Markets submission checklist, due 1:00 AM MYT Dec 7, 2026 (public repo, README, video, AI attribution, prize tracks and sponsor integrations used, deployed URL, screenshots, team info).
7. `features`: 3 to 6 pending or new features, picked from docs/PLAN.md and docs/SPEC.md and not yet done (for example option C per-intent one-time key, a real wallet signing prompt). Give each a priority and a one-line why.
8. Up to 3 extra keys (`extra-<slug>`) for anything else worth doing that you find while reading the code and docs.

(b) `docs/HANDOVER.md`, covering:
- Current state: main HEAD, what works end to end, and what's demo versus live.
- What's done, M0 to M12, with PR numbers. Use `git log --merges origin/main` and the merged-PR list below.
- What's left, in priority order. Link each item to its issue with the literal placeholder `{{ISSUE:<key>}}`; the driver replaces these with real issue numbers.
- How to run, test and deploy, with the commands.
- Env var NAMES only. Grep the code for process.env and import.meta.env, and never write values.
- Claude Code workflow notes: `claude -p --model sonnet`, unset secret envs for Claude runs, the commit identity, no trailers, merge commits only.
- A ready-to-paste Claude Code prompt per issue.
Link HANDOVER.md from README.md. CI still has to pass.

Merged PRs:
#32 MCP: round group_summary drift and rate-limit POST /api/mcp
#31 M7: execute one approved intent on Hyperliquid testnet (option B demo signer)
#30 M11 MCP/x402 (read-only demo, unpaid 402)
#29 M10 ENS identity (read-only)
#28 Add MIDBOOK_TRUST_PROXY: ignore X-Forwarded-For by default, rightmost hop behind a proxy
#27 Production API server: shared handlers, node:http prod server, no decisions on M6-denied intents
#26 M9 Uniswap quotes (read-only)
#25 Rename user-visible drafted moves to intents
#24 Console polish: human audit labels and a scrolling hedge table at 390
#23 Chart polish: $0 tick clearance, last x-axis day, All starts at first event
#22 Wire Telegram approve/reject to the shared HCS audit log
#21 Deploy plan: docs/DEPLOY.md for the Hostinger VPS (no deploy)
#20 M12 docs: README, keys note, demo script, and attribution
#19 Fix Telegram double /status reply (update_id dedupe + process-held lock)
#18 M1c: Portfolio snapshot (depends on #17)
#17 M1b: multi-address watchlist
#16 M5: Telegram bot (/status, alerts, approve/reject via M4 decide)
#15 M8: post M4 draft events to the HCS audit topic
#14 Add a rate limit and origin check to /api/explain
#13 M4: draft and approve hedge fixes (no execution)
#12 M3 follow-up: human labels in explain, no + on margin used
#11 M8: Hedera HCS audit log (testnet)
#10 Make landing security copy literally accurate
#9 M6: caps and allowlist policy
#8 M12: landing design pass
#7 M3: Explain a hedge group (net-PnL framing, OpenRouter, demo/live labels)
#6 Record option C: per-move one-time key execution
#5 M12: landing page
#4 M2: hedge-group view
#3 M1: read-only portfolio console
#2 CI: typecheck, lint, build and Playwright on PRs
