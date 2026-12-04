You are writing a deploy plan document only, in the git worktree at /workspace/midbook-deploy-plan, branch `deploy-plan` (from origin/main, b6b2acc). Commit your own work with git in 1 or 2 small commits. Never push, never touch the remote, never switch to or commit on main, never set or use any API key or token, never read, print or echo any secret value, never SSH, never deploy, never create or edit files on any VPS. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/deploy-plan.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, README.md, .env.example, package.json, vite.config.ts, server/vite-plugin.ts, server/explain-guard.ts, server/hcs/vite-plugin.ts, and server/telegram/run.ts, lock.ts, offset.ts, pollLoop.ts first. Write only `docs/DEPLOY.md` plus the attribution row for that file. Do not change application code, tests, config, CI, README, CLAUDE.md, or .env.example. (The M12 README rewrite is on a separate PR; this branch is from current main.)

Make no quantum-resistant, quantum-proof, or AI-proof claims. No unverified claims: do not invent Jian's VPS IP, OS version, existing nginx config, domains, or installed packages. Hostinger is mentioned only as the intended host (a Linux VPS). Give a conservative plan that would work on a generic Hostinger KVM VPS with systemd, nginx (or Caddy), and TLS. Do not write a click-path for hPanel you have not verified.

## What to write in docs/DEPLOY.md

A plan for running `/api/explain`, `/api/audit`, and the Telegram bot on Jian's Hostinger VPS. Names of env vars only, never values.

Cover all of:
- **Process manager.** Recommend systemd user or system units (or a single unit with two services): one for the API process, one for `pnpm bot` (or `tsx server/telegram/run.ts`). Restart on failure. Do not require Docker.
- **Env and secret handling (names only).** Server-side env only, never `VITE_`, never committed, never printed in logs. Point at `.env.example`. Relevant names: `OPENROUTER_API_KEY`, `MIDBOOK_LLM_MODEL`, `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_CHAT_ID`, `TELEGRAM_WATCH_ADDRESSES`, `TELEGRAM_POLL_SECONDS`, `TELEGRAM_DEMO_ALERT`, `TELEGRAM_OFFSET_FILE`, `TELEGRAM_LOCK_FILE`, `HEDERA_ACCOUNT_ID`, `HEDERA_PRIVATE_KEY`, `HEDERA_TOPIC_ID`, `MIDBOOK_AUDIT_OFFLINE`. A public deploy **must** set `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` (comma-separated exact origins, no trailing slash); empty means localhost/127.0.0.1 only, so public traffic gets 403. `TELEGRAM_DEMO_ALERT` must not be `1` on a standing production process.
- **Reverse proxy and TLS.** Terminate TLS on nginx or Caddy; proxy `/api/*` to the Node process. Mention Let's Encrypt / certbot as a typical path, not a Hostinger-specific claim. Trust `X-Forwarded-For` for the explain rate limiter only if the proxy overwrites that header; otherwise a client can spoof it and get a fresh bucket. The origin check does not depend on that header.
- **Allowed origins and rate limits that already exist.** Describe the current `/api/explain` guard (`server/explain-guard.ts`): origin allowlist (403), in-memory per-IP limit default 30 / 60s (429, Retry-After). Describe `/api/audit`: GET is the public-mirror list; POST is same-origin, JSON, 4 KB, draft events only, 25-post cap per process, 503 if not configured or offline.
- **Logs.** journald or a file under a fixed path. Log lines must not include tokens, private keys, or raw message text. The Telegram bot's existing logs are type-only for accepted updates.
- **Restarts and single-instance for the bot.** The bot is long polling, not a webhook. Only one poller may run: lock file (`TELEGRAM_LOCK_FILE`, default `./.midbook-telegram.lock`, cwd-relative — recommend an absolute path in env), persisted getUpdates offset (`TELEGRAM_OFFSET_FILE`), and it clears any webhook on startup. A second poller gets a lock failure (or HTTP 409 if two somehow poll). The unit should Restart=on-failure and start after the lock path's directory exists. Note that a cwd-relative default lock can miss a second process started from another directory; set an absolute lock path on the VPS.
- **Rollback.** Previous built artefacts or a previous git commit, restart the units, confirm `/api` health and that only one bot process holds the lock. No mainnet, no fund movement.

## Critical constraint, say it clearly

`/api/explain` and `/api/audit` are currently Vite dev (and preview) middleware only (`explainPlugin` and `auditPlugin` in `vite.config.ts`, mounted in `configureServer` and `configurePreviewServer`). A `pnpm build` static dist served by nginx does **not** include these APIs. `vite preview` is also not a production server.

**Do not build a production API server in this PR.** Scope that as a follow-up: extract the existing handlers (`handleExplain` / `checkExplainRequest`, `handleAudit` / the HCS service) into a small Node HTTP server (or equivalent) that can run behind the proxy; keep the same origin check, rate limit, same-origin POST rules, body cap, and audit post cap; do not add new behaviour. Until that exists, the only honest way to run the APIs is the Vite dev or preview server, which is not recommended as a public production deployment. Say so.

The Telegram bot (`pnpm bot`) is already a standalone Node process and can be deployed now, independently of the API follow-up.

## Finish

Add an AI_ATTRIBUTION row for `docs/DEPLOY.md` in the same commit as the file, and a Prompts-used pointer if you add a section. After commits, run `git log --format='%B' -n 5` and confirm no Co-Authored-By trailers. Print a short finish report: files, SHAs, any assumption you had to leave unverified. Do not push.
