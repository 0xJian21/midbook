# Midbook deploy plan

A plan for running `/api/explain`, `/api/audit` and the Telegram bot on a Linux VPS (the intended host is Jian's Hostinger VPS). This is a plan, not a record of a deployment. Nothing here has been run on the VPS. Its IP, OS version, existing web server config, domain and installed packages are not known to this document, so every step below is generic and must be checked on the box first.

Env vars are named here, never valued. The names and their meaning are in `.env.example`.

## Critical constraint: the APIs are not deployable yet

`/api/explain` and `/api/audit` exist only as Vite middleware: `explainPlugin` and `auditPlugin` in `vite.config.ts`, mounted in `configureServer` and (for explain) `configurePreviewServer`. Consequences:

- `pnpm build` produces a static `dist/`. Serving it with nginx or Caddy gives you the landing page and the console, but **no `/api/*` routes**. Explain falls back to nothing server-side, and the audit mirror and posts do not work.
- `vite preview` is not a production server, and Vite's own docs say so. `auditPlugin` mounts only in `configureServer` (the dev server), so it is not even served by `preview`.
- The only way to run the APIs today is the Vite dev server (`pnpm dev`). That is not recommended as a public production deployment.

**Follow-up (not part of this PR, and not built here):** extract the existing handlers (`handleExplain` and `checkExplainRequest` from `server/explain.ts` and `server/explain-guard.ts`; `handleAudit` and the HCS service from `server/hcs/`) into a small Node HTTP server that runs behind the proxy. It must keep the same origin check, rate limit, same-origin POST rules, body caps and audit post cap, and add no new behaviour. Until it exists, deploy only the static site and the bot.

The Telegram bot (`pnpm bot`) is already a standalone Node process. It can be deployed now, independent of the API follow-up.

## What can be deployed now

| Piece | Now | How |
| --- | --- | --- |
| Static site (`/`, `/app`) | yes | `pnpm build`, serve `dist/` from nginx or Caddy |
| Telegram bot | yes | systemd service running `pnpm bot` |
| `/api/explain`, `/api/audit` | no | needs the follow-up server above |

The sections below describe the target setup, including the API unit, so the follow-up has a place to land. Treat the API unit as a template that stays disabled until that server exists.

## Process manager: systemd

Use system units (not Docker). Two services, each `Restart=on-failure`. Create a dedicated unprivileged user (name is your choice; `midbook` below is a placeholder) that owns the checkout and has no login shell.

Prerequisites to confirm on the box, not assumed: a Node version that satisfies the repo and runs `tsx`, and pnpm. `tsx` and `vite` are devDependencies, so install with a full `pnpm install` (not `--prod`), or the bot will not start.

### Bot unit (deployable now)

Sketch, with placeholder paths. Check the real node, pnpm and checkout locations first.

```ini
# /etc/systemd/system/midbook-bot.service
[Unit]
Description=Midbook Telegram bot (long polling, single instance)
After=network-online.target
Wants=network-online.target

[Service]
User=midbook
WorkingDirectory=/srv/midbook
EnvironmentFile=/etc/midbook/midbook.env
# Directories systemd creates for us, owned by User:
RuntimeDirectory=midbook
StateDirectory=midbook
Environment=TELEGRAM_LOCK_FILE=/run/midbook/telegram.lock
Environment=TELEGRAM_OFFSET_FILE=/var/lib/midbook/telegram-offset
ExecStart=/usr/bin/env pnpm bot
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Notes:

- `pnpm bot` runs `tsx server/telegram/run.ts`. The bot reads `process.env` only (it does not load `.env` itself), so the env must come from `EnvironmentFile=`. Do not rely on a `.env` in the checkout.
- `RuntimeDirectory=midbook` creates `/run/midbook` before start, which satisfies "the lock path's directory exists". It is cleared on reboot, so a lock never outlives a reboot, while the offset lives under `StateDirectory` and persists.
- The `Environment=` lines for the lock and offset paths are absolute on purpose; see the next section.
- On a signal the bot exits at once and its exit hook frees the lock, so `systemctl restart` is safe. An update cut short by the exit is replayed (at-least-once).

### API unit (template, enable only after the follow-up server exists)

A second unit, `midbook-api.service`, with the same user, `EnvironmentFile=` and `Restart=on-failure`, whose `ExecStart` is the future Node server listening on a loopback port (for example `127.0.0.1:<port>`, port chosen then). Do not point it at `pnpm dev` or `vite preview` for a public site. If you must run the dev server briefly for a private demo, bind it to loopback and put it behind the proxy with the origin list set; this is a stopgap, not a deployment.

## Env and secret handling (names only)

- Server-side only. Never a `VITE_` name, never committed, never printed in logs. `.env` stays in `.gitignore`; `.env.example` has names only.
- Put the values in one root-owned file outside the checkout, read via `EnvironmentFile=` (for example `/etc/midbook/midbook.env`), mode 0600 or 0640 with the service group, readable only by the service user. Create and fill it by hand on the VPS. Never paste values into chat, tickets, shell history on shared machines or this repo.
- Names used by the services:
  - Explain: `OPENROUTER_API_KEY`, `MIDBOOK_LLM_MODEL`, `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`
  - Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_CHAT_ID`, `TELEGRAM_WATCH_ADDRESSES`, `TELEGRAM_POLL_SECONDS`, `TELEGRAM_DEMO_ALERT`, `TELEGRAM_OFFSET_FILE`, `TELEGRAM_LOCK_FILE`
  - Hedera (testnet only): `HEDERA_ACCOUNT_ID`, `HEDERA_PRIVATE_KEY`, `HEDERA_TOPIC_ID`, `MIDBOOK_AUDIT_OFFLINE`
- **`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` must be set on any public deploy.** It is a comma-separated list of exact origins with no trailing slash (for example `https://your-site.example`). Empty means `localhost` and `127.0.0.1` only (any port), so public traffic gets 403.
- **`TELEGRAM_DEMO_ALERT` must not be `1` on a standing production process.** `1` sends a demo intent to the owner on every start, so every restart would re-send it. Leave it unset.
- `TELEGRAM_OWNER_CHAT_ID` empty means the bot ignores everyone and logs each chat id it sees. That is the way to find your id on first run, then set it and restart.
- `HEDERA_ACCOUNT_ID` and `HEDERA_PRIVATE_KEY` are needed only to post audit messages, and Hedera is testnet only: the only transactions are one topic create and audit messages, never HBAR transfers. The bot does not need them. Do not put them in the bot's environment if you split the env files (recommended once the API server exists: one file per service, each with only the names it uses).
- `MIDBOOK_AUDIT_OFFLINE=1` makes the audit API never touch the network (GET returns an empty mirror, POST returns 503).
- No mainnet keys, seed phrases or trade keys belong on this box. Phase 1 is read-only.

## Reverse proxy and TLS

Terminate TLS on nginx or Caddy (whichever you confirm is, or can be, installed). Serve `dist/` for `/` and `/app` (with a fallback to `index.html` for the client router), and proxy `/api/*` to the Node process on loopback once it exists. Redirect HTTP to HTTPS.

- Certificates: Let's Encrypt via certbot (nginx) is a typical path; Caddy obtains and renews certificates itself. This is general practice, not a claim about Hostinger tooling. The domain and its DNS must point at the VPS first; the domain is not known to this document.
- Do not expose the Node process directly: bind it to `127.0.0.1` and open only 80 and 443 in the firewall. Confirm the firewall tooling on the box.
- **`X-Forwarded-For`.** The explain limiter keys on the first `X-Forwarded-For` entry, falling back to the socket address (`clientIp` in `server/explain-guard.ts`). That is safe only if the proxy overwrites the header with the real client address (nginx: `proxy_set_header X-Forwarded-For $remote_addr;`; not `$proxy_add_x_forwarded_for`, which appends to a client-supplied value). If the proxy appends or passes it through, a client can send a different value per request and get a fresh bucket each time. Verify with a test request once deployed.
- The origin check does not depend on that header. It uses `Origin` (or `Referer` when `Origin` is absent).
- The audit POST same-origin check compares `Origin`'s host with the `Host` header, so the proxy must pass the original `Host` through (nginx: `proxy_set_header Host $host;`, which drops a non-default port, so confirm it matches the browser's `Origin`).

## The guards that already exist

### `POST /api/explain` (`server/explain-guard.ts`)

1. Method must be POST, else 405.
2. Origin allowlist: the `Origin` header (or `Referer`, if there is no `Origin`) must be in `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`. Missing, unparsable or unlisted gives 403. Empty list means localhost and 127.0.0.1 only.
3. In-memory per-IP limit: default 30 requests per 60 s window (`MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`; invalid or 0 uses the default). Over the limit gives 429 with `Retry-After`.
4. Body capped at 16 KB. Without `OPENROUTER_API_KEY`, or on any upstream failure, Explain returns the rule-based text.

The limiter is per process and in memory: a restart resets it, and two processes would each have their own.

### `/api/audit` (`server/hcs/vite-plugin.ts`)

- `GET`: the public mirror list of audit events (topic, network, events). Offline or not configured returns a fixed empty or 503 reply.
- `POST`: same-origin only (`Origin` host must equal `Host`), `Content-Type: application/json`, body at most 4 KB, `draft_event` events only. A per-process cap of 25 posts; duplicates by event id return the first result without using the cap. `503` if not configured or offline. Errors are fixed codes; error text is never echoed.

The cap resets on a process restart. It is a runaway guard on testnet, not a quota.

## Logs

- Use journald (`journalctl -u midbook-bot`), or a file under a fixed absolute path with logrotate. Pick one; do not leave logs to wander in the checkout.
- Log lines must not include tokens, private keys, or raw message text. The bot's existing logs are type-only for accepted updates and callbacks (no chat text, no chat id for delivered demo alerts). The one exception to know about: with `TELEGRAM_OWNER_CHAT_ID` empty, the bot logs the chat ids it sees. Set the owner id and restart once you have it.
- Do not enable verbose request-body logging in nginx, Caddy or any wrapper. Do not put values on a command line (`ps` shows them); use `EnvironmentFile=`.
- Restrict journal and log access to the people who administer the box.

## Restarts and single instance (the bot)

The bot uses long polling (`getUpdates`), not a webhook, so exactly one poller may run.

- **Lock file** (`TELEGRAM_LOCK_FILE`, default `./.midbook-telegram.lock`): an exclusive pid file. A second poller exits with "Another Midbook Telegram poller is already running". A lock whose pid is dead or unreadable is stolen.
- **The default is cwd-relative.** A second process started from another directory would use a different lock file and miss the first one. Set an absolute path on the VPS (the unit above does) and use the same value for every way the bot could be started, including manual runs.
- **Offset file** (`TELEGRAM_OFFSET_FILE`, default `./.midbook-telegram-offset`): the next `getUpdates` offset, written after each handled update, so a restart does not skip updates and replays at most the update that was in flight. Keep it somewhere that survives reboots, and use an absolute path.
- **Webhook cleared at startup.** The loop calls `deleteWebhook` before polling. If something else (another host, a leftover test process, a webhook set elsewhere) is also polling, Telegram answers HTTP 409 to one of them. 409 in the logs means a second consumer exists somewhere; find and stop it. Do not just restart in a loop.
- The unit uses `Restart=on-failure`. A start that fails because the lock is held exits non-zero and will be retried every `RestartSec`; that is correct while a genuine instance runs, but it is a sign to check for a stray manual `pnpm bot`.
- Never run `pnpm bot` by hand on the VPS while the service is up. Use `systemctl stop midbook-bot` first.

## Rollout order

1. Confirm what the box already has (OS, Node, pnpm, web server, firewall, domain). Write the findings down; do not assume.
2. Create the service user, checkout, `pnpm install`, `pnpm build`, and the root-owned env file (by hand).
3. Start the bot unit, check `journalctl`, confirm "Midbook Telegram bot started", and `/status` from the owner chat.
4. Put nginx or Caddy and TLS in front of `dist/`. Do not add `/api` routes until the API server exists.
5. When the API follow-up lands: add its unit, set `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, proxy `/api/*`, and run the checks below.

## Checks after a deploy

- `systemctl status midbook-bot` active; exactly one `tsx server/telegram/run.ts` process (`pgrep -af` for it); the lock file exists at the configured absolute path and holds that process's pid.
- Site loads over HTTPS; the HTTP side redirects.
- Once the API exists: `/api` health (a `GET /api/audit` returning JSON; there is no dedicated health route today, so do not invent one); `POST /api/explain` from the real site origin succeeds, from a different `Origin` returns 403, and a burst over the limit returns 429 with `Retry-After`; a spoofed `X-Forwarded-For` does not give a new bucket.
- No secret value appears in `journalctl` output or the nginx and Caddy logs.

## Rollback

Keep the previous built `dist/` (for example as a dated directory with a symlink the server points at) and know the previous git commit.

1. Static site: repoint the symlink at the previous `dist/`, or check out the previous commit and rebuild. Reload the proxy.
2. Bot (and API once it exists): check out the previous commit, `pnpm install`, then `systemctl restart midbook-bot` (and the API unit).
3. Confirm: `/api` health once the API exists; the bot is `active`; exactly one bot process holds the lock (pid in the lock file matches the running process; no stray poller); no 409s in the log.
4. Rolling back never involves funds: Phase 1 is read-only, the audit log is testnet-only, and no mainnet trade or fund movement is part of any deploy step.

## Open items (unverified, to resolve on the box)

- VPS OS, Node and pnpm versions and install paths.
- Whether nginx or Caddy is installed, what its current config serves, and which one to use.
- The domain, DNS and the exact public origin to put in `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`.
- Firewall tooling and what the Hostinger panel exposes. This document makes no claim about hPanel.
- Service user name and checkout path (placeholders above).
- The API follow-up server: not built, so the API unit and the `/api/*` proxy rules are untested sketches.
