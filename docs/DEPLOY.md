# Midbook deploy plan

A plan for running `/api/explain`, `/api/audit`, `/api/execute`, `/api/quote`, `/api/ens` and the Telegram bot on a Linux VPS (the intended host is Jian's Hostinger VPS). This is a plan, not a record of a deployment. Nothing here has been run on the VPS. Its IP, OS version, existing web server config, domain and installed packages are not known to this document, so every step below is generic and must be checked on the box first.

Env vars are named here, never valued. The names and their meaning are in `.env.example`.

## What runs where

`pnpm build` produces a static `dist/`. `pnpm start` (`tsx server/prod.ts`) is a small `node:http` server that serves `dist/` (`/` is the prerendered `index.html`, the other client routes in `src/lib/clientRoutes.ts` get `shell.html`, an unknown path gets a 404, and unknown `/api/*` a JSON 404) and mounts `/api/explain`, `/api/audit`, `/api/execute`, `/api/quote` and `/api/ens`. It uses the same route modules as the Vite dev plugins (`server/api/explain-route.ts`, `server/api/audit-route.ts`, `server/api/execute-route.ts`, `server/api/eth-read-route.ts`), so the origin check, rate limits, body caps, same-origin POST rule, audit post cap and execute guards are identical in dev and prod.

A client route with repeated slashes or needless percent-encoding (`/app//`, `/%61pp`) is a 308 to its usual spelling. The Vercel routes (`scripts/vercel-config.ts`) do the same for repeated slashes only: a route pattern cannot decode, so `/%61pp` stays a 404 there. These routes are untested on Vercel itself, which may also normalise a path before it matches one.

Text files are sent with gzip to clients that accept it, and pages carry an ETag, so a repeat visit gets a 304. API replies are not compressed.

It does not terminate TLS and has no proxy features: put nginx or Caddy in front (see below). `vite preview` is not a production server; use `pnpm start`.

Settings (names only, see `.env.example`): `MIDBOOK_SERVER_HOST` (default `127.0.0.1`), `MIDBOOK_SERVER_PORT` (default `3000`; invalid or out-of-range uses the default), `MIDBOOK_DIST_DIR` (default `./dist`). The server exits at startup if `dist/index.html` or `dist/shell.html` is missing. It logs one startup line (host and port) and error types only. SIGINT and SIGTERM close it cleanly.

## What can be deployed

| Piece | Now | How |
| --- | --- | --- |
| Site and API (`/`, `/app`, `/api/explain`, `/api/audit`, `/api/execute`, `/api/quote`, `/api/ens`) | yes, untested on the VPS | `pnpm build`, systemd service running `pnpm start` on loopback, behind nginx or Caddy |
| Telegram bot | yes | systemd service running `pnpm bot` |

Nothing here has been deployed or tested on the VPS.

## Process manager: systemd

Use system units (not Docker). Two services (API and bot), each `Restart=on-failure` (units in `deploy/`). Create a dedicated unprivileged user (name is your choice; `midbook` below is a placeholder) that owns the checkout and has no login shell.

Prerequisites to confirm on the box, not assumed: a Node version that satisfies the repo and runs `tsx`, and pnpm. `tsx` and `vite` are devDependencies, so install with a full `pnpm install` (not `--prod`), or neither `pnpm start` nor the bot will start.

The unit files are in `deploy/`: `midbook-api.service`, `midbook-bot.service`, `midbook.nginx.conf` and the env template `midbook.env.example`. The numbered steps are in "Copy-paste deploy" below.

Notes:

- `pnpm bot` runs `tsx server/telegram/run.ts`. The bot reads `process.env` only (it does not load `.env` itself), so the env must come from `EnvironmentFile=`. Do not rely on a `.env` in the checkout.
- `RuntimeDirectory=midbook` creates `/run/midbook` before start, which satisfies "the lock path's directory exists". It is cleared on reboot, so a lock never outlives a reboot, while the offset lives under `StateDirectory` and persists. The env template points `TELEGRAM_LOCK_FILE` and `TELEGRAM_OFFSET_FILE` at them.
- On a signal the bot exits at once and its exit hook frees the lock, so `systemctl restart` is safe. An update cut short by the exit is replayed (at-least-once).
- Run `pnpm build` before (re)starting the API: it serves whatever is in `dist/` and refuses to start without `dist/index.html` and `dist/shell.html`. Keep it on a loopback host. Do not use `pnpm dev` or `vite preview` for a public site.

## Copy-paste deploy

Placeholders: domain `midbook.example.com`, user `midbook`, checkout `/srv/midbook`, repo URL `<REPO_URL>`. Change them everywhere (the files in `deploy/` use the same names). Run as a sudo-capable admin on a fresh Debian or Ubuntu VPS. Nothing here has been run on the real box.

1. DNS: point an A (and AAAA) record for `midbook.example.com` at the VPS. Open only 22, 80 and 443 in the firewall.
2. Packages (Node 22 to match CI; check `node -v`):
   ```bash
   sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx git curl
   # Node 22 from NodeSource or nvm, then:
   sudo npm install -g pnpm@10.34.6
   ```
3. User and checkout (no login shell, owns the checkout):
   ```bash
   sudo useradd --system --create-home --shell /usr/sbin/nologin midbook
   sudo mkdir -p /srv/midbook && sudo chown midbook:midbook /srv/midbook
   sudo -u midbook git clone <REPO_URL> /srv/midbook
   ```
4. Install and build (a full install: `tsx` and `vite` are devDependencies):
   ```bash
   cd /srv/midbook
   sudo -u midbook pnpm install --frozen-lockfile
   sudo -u midbook pnpm build
   ```
5. Env file, filled by hand (never paste values into chat or this repo). Set `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS=https://midbook.example.com` and leave `HL_TESTNET_AGENT_KEY` unset:
   ```bash
   sudo install -d -m 0750 -o root -g midbook /etc/midbook
   sudo install -m 0640 -o root -g midbook /srv/midbook/deploy/midbook.env.example /etc/midbook/midbook.env
   sudoedit /etc/midbook/midbook.env
   ```
   One file feeds both services, so the bot also sees the API's names. Leave the Explain values empty if you do not need them, or split the file per service.
6. systemd:
   ```bash
   sudo cp /srv/midbook/deploy/midbook-api.service /srv/midbook/deploy/midbook-bot.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now midbook-api
   journalctl -u midbook-api -n 20 --no-pager   # "Midbook server listening on 127.0.0.1:3000"
   ```
   Start the bot only once `TELEGRAM_BOT_TOKEN` is set: `sudo systemctl enable --now midbook-bot`, then look for "Midbook Telegram bot started". With `TELEGRAM_OWNER_CHAT_ID` empty it logs the chat ids it sees: write yours into the env file and `sudo systemctl restart midbook-bot`.
7. nginx, first with HTTP only so certbot can validate:
   ```bash
   sudo cp /srv/midbook/deploy/midbook.nginx.conf /etc/nginx/sites-available/midbook
   sudo sed -i 's/midbook.example.com/<YOUR_DOMAIN>/g' /etc/nginx/sites-available/midbook
   ```
   Comment out the whole `listen 443` server block (it needs certificates that do not exist yet), then:
   ```bash
   sudo ln -s /etc/nginx/sites-available/midbook /etc/nginx/sites-enabled/midbook
   sudo nginx -t && sudo systemctl reload nginx
   ```
8. certbot (issues the certificate and renews it on a timer):
   ```bash
   sudo certbot certonly --nginx -d <YOUR_DOMAIN>
   ```
   Uncomment the `listen 443` block, then `sudo nginx -t && sudo systemctl reload nginx`.
9. Smoke tests (replace the domain). `MIDBOOK_TRUST_PROXY=1` is already in the env template:
   ```bash
   D=https://midbook.example.com
   curl -s -o /dev/null -w '%{http_code}\n' "$D/"                 # 200
   curl -s -o /dev/null -w '%{http_code}\n' "$D/app"              # 200 (client route, shell.html)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/nope"             # 404
   curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "$D/app//"  # 308 to $D/app
   curl -s -o /dev/null -w '%{http_code}\n' --path-as-is "$D//evil.example/x"  # 404, never a redirect
   curl -s -o /dev/null -w '%{http_code}\n' "http://midbook.example.com/"  # 301 to https
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/nope"         # 404 JSON
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/audit"        # 200 (503 if the audit is offline or unconfigured)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/x402/summary" # 402
   curl -s -o /dev/null -w '%{http_code}\n' -X POST "$D/api/explain" -H 'Content-Type: application/json' -H "Origin: $D" -d '{}'                    # 400 (origin accepted, body invalid)
   curl -s -o /dev/null -w '%{http_code}\n' -X POST "$D/api/explain" -H 'Content-Type: application/json' -H 'Origin: https://evil.example' -d '{}' # 403
   curl -s -w ' %{http_code}\n' -X POST "$D/api/execute" -H 'Content-Type: application/json' -H "Origin: $D" -d '{}'  # 503 not_configured on Vercel whatever HL_TESTNET_AGENT_KEY is; on the VPS, 503 not_configured while it is unset
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/quote?underlying=ETH&amount=3" -H "Origin: $D"            # 200 (live Uniswap quote; 502 rpc_failed if the RPC is down)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/ens?address=0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" -H "Origin: $D"  # 200 (name vitalik.eth)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/quote?underlying=ETH&amount=3" -H 'Origin: https://evil.example' # 403
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/connectors"   # 200 (statuses from env presence only, no values)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/polymarket/trending" -H 'Sec-Fetch-Site: same-origin'                 # 200 (502 if Gamma is down)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/news/feed?source=cointelegraph" -H 'Sec-Fetch-Site: same-origin'      # 200 (502 if the feed is down)
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/polymarket/trending" -H 'Origin: https://evil.example'                # 403
   curl -s -o /dev/null -w '%{http_code}\n' "$D/api/news/feed?source=cointelegraph" -H 'Origin: https://evil.example'     # 403
   ```
   The `/api/explain` 400 for `{}` is the expected answer to an invalid body; the point is that it is not 403. For the 429, send more than `MIDBOOK_EXPLAIN_RATE_LIMIT` (default 30) requests in a window and expect `Retry-After`. Then check that `journalctl -u midbook-api` shows no secret values.
10. Update:
    ```bash
    cd /srv/midbook
    sudo -u midbook git fetch && sudo -u midbook git pull --ff-only
    sudo -u midbook pnpm install --frozen-lockfile
    sudo -u midbook pnpm build
    sudo systemctl restart midbook-api midbook-bot
    ```
    Run `pnpm install --frozen-lockfile` after every update (any pull, checkout or rollback that moves `HEAD`), before restarting either service. A checkout on a newer `HEAD` than its `node_modules` fails to start: on Dec 4 the bot crashed five times with `ERR_MODULE_NOT_FOUND: Cannot find package '@noble/hashes'` until dependencies were installed. The bot unit also runs `pnpm install --frozen-lockfile` before each start (`ExecStartPre` in `deploy/midbook-bot.service`; a no-op when nothing changed), so a restart on a moved `HEAD` repairs itself. The API unit does not, so the two never install into the same `node_modules` at once; the API also needs `pnpm build`, so always run this whole step.
11. Rollback: see "Rollback" below. In short: `git log --oneline -5`, `sudo -u midbook git checkout <previous-commit>`, rerun step 10 from `pnpm install`, and re-run the smoke tests.

## Env and secret handling (names only)

- Server-side only. Never a `VITE_` name, never committed, never printed in logs. `.env` stays in `.gitignore`; `.env.example` has names only.
- Put the values in one root-owned file outside the checkout, read via `EnvironmentFile=` (for example `/etc/midbook/midbook.env`), mode 0600 or 0640 with the service group, readable only by the service user. Create and fill it by hand on the VPS. Never paste values into chat, tickets, shell history on shared machines or this repo.
- Names used by the services:
  - Explain: `OPENROUTER_API_KEY`, `MIDBOOK_LLM_MODEL`, `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, `MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`, `MIDBOOK_TRUST_PROXY` (set to `1` in the EnvironmentFile when behind nginx)
  - Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_OWNER_CHAT_ID`, `TELEGRAM_WATCH_ADDRESSES`, `TELEGRAM_POLL_SECONDS`, `TELEGRAM_DEMO_ALERT`, `TELEGRAM_OFFSET_FILE`, `TELEGRAM_LOCK_FILE`
  - Server: `MIDBOOK_SERVER_HOST`, `MIDBOOK_SERVER_PORT`, `MIDBOOK_DIST_DIR`
  - Audit log: `MIDBOOK_AUDIT_OFFLINE`
  - Uniswap quote and ENS (read-only `eth_call`): `MIDBOOK_ETH_RPC_URL` (optional; keyless public default), `MIDBOOK_AGENT_ENS` (optional), `MIDBOOK_QUOTE_RATE_LIMIT`, `MIDBOOK_QUOTE_RATE_WINDOW_MS`, `MIDBOOK_ENS_RATE_LIMIT`, `MIDBOOK_ENS_RATE_WINDOW_MS` (optional)
  - M7 execute (Hyperliquid testnet only): `MIDBOOK_EXECUTE_RATE_LIMIT`, `MIDBOOK_EXECUTE_RATE_WINDOW_MS` (optional), `HL_TESTNET_AGENT_KEY`. **Leave it unset on the production deploy unless Jian decides otherwise.** Without it the server starts normally and `POST /api/execute` answers 503 `not_configured`. It is the API unit's only, never the bot's.
- **`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` must be set on any public deploy.** It is a comma-separated list of exact origins with no trailing slash (for example `https://your-site.example`). Empty means `localhost` and `127.0.0.1` only (any port), so public traffic gets 403.
- **`TELEGRAM_DEMO_ALERT` must not be `1` on a standing production process.** `1` sends a demo intent to the owner on every start, so every restart would re-send it. Leave it unset.
- `TELEGRAM_OWNER_CHAT_ID` empty means the bot ignores everyone and logs each chat id it sees. That is the way to find your id on first run, then set it and restart.
- Split the env files if you like (recommended: one file per service, each with only the names it uses).
- `MIDBOOK_AUDIT_OFFLINE=1` makes the audit API keep no log (GET returns an empty list, POST returns 503).
- No mainnet keys, seed phrases or mainnet trade keys belong on this box. The only trade key the code can use is the M7 testnet demo signer (`HL_TESTNET_AGENT_KEY`), and it stays unset here unless Jian decides otherwise.

## Reverse proxy and TLS

Terminate TLS on nginx or Caddy (whichever you confirm is, or can be, installed). Either proxy everything (static and `/api/*`) to the Node server on loopback, or serve `dist/` from the proxy (with `shell.html` for the client routes in `src/lib/clientRoutes.ts` and as the 404 page) and proxy only `/api/*`. Redirect HTTP to HTTPS.

- Certificates: Let's Encrypt via certbot (nginx) is a typical path; Caddy obtains and renews certificates itself. This is general practice, not a claim about Hostinger tooling. The domain and its DNS must point at the VPS first; the domain is not known to this document.
- Do not expose the Node process directly: bind it to `127.0.0.1` and open only 80 and 443 in the firewall. Confirm the firewall tooling on the box.
- **`X-Forwarded-For`.** With `MIDBOOK_TRUST_PROXY=1` (set it in the EnvironmentFile behind nginx) the explain limiter keys on only the rightmost `X-Forwarded-For` hop, falling back to the socket address if the header is missing or its last hop is empty (`clientIp` in `server/explain-guard.ts`). Earlier hops are client-supplied and ignored. Use `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` in nginx: it appends the client address, which is the hop the limiter reads. Without the flag (or with any value other than `1`) the header is ignored and the limiter sees only the proxy's loopback address, so all users share one bucket. Do not set the flag if the Node port is reachable without the proxy. Verify with a test request once deployed.
- The origin check does not depend on that header. It uses `Origin` (or `Referer` when `Origin` is absent).
- The audit POST same-origin check compares `Origin`'s host with the `Host` header, so the proxy must pass the original `Host` through (nginx: `proxy_set_header Host $host;`, which drops a non-default port, so confirm it matches the browser's `Origin`).

## The guards that already exist

### `POST /api/explain` (`server/api/explain-route.ts`, `server/explain-guard.ts`)

1. Method must be POST, else 405.
2. Origin allowlist: the `Origin` header (or `Referer`, if there is no `Origin`) must be in `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`. Missing, unparsable or unlisted gives 403. Empty list means localhost and 127.0.0.1 only.
3. In-memory per-IP limit: default 30 requests per 60 s window (`MIDBOOK_EXPLAIN_RATE_LIMIT`, `MIDBOOK_EXPLAIN_RATE_WINDOW_MS`; invalid or 0 uses the default). Over the limit gives 429 with `Retry-After`. `POST /api/mcp` uses the same limiter and settings with its own per-IP counter.
4. Body capped at 16 KB. Without `OPENROUTER_API_KEY`, or on any upstream failure, Explain returns the rule-based text.

The limiter is per process and in memory: a restart resets it, and two processes would each have their own.

### `/api/audit` (`server/api/audit-route.ts`)

- `GET`: the public mirror list of audit events (topic, network, events). Offline or not configured returns a fixed empty or 503 reply.
- `POST`: same-origin only (`Origin` host must equal `Host`), `Content-Type: application/json`, body at most 4 KB, `draft_event` events only. A recorded `drafted` event M6 allows returns a single-use `approvalToken` in that reply (server memory, 10 minutes, 500 cap, bound to the intent's fields); an `approved` event needs it in the `x-midbook-approval` header, else 403 `approval_token_required` or `approval_token_invalid` and nothing is recorded. Intent ids end in a random suffix, so a drafted post cannot be claimed first by someone else. A repeated drafted post that sends the intent's current token (live or expired) in `x-midbook-approval` gets a fresh one; without it, nothing. A restart forgets tokens, so the intent must be stated again. The token stops blind forged approvals, not a script in the same page; it does not prove a human. The Telegram bot is unaffected (it records in its own process, gated by the owner chat id). A per-process cap of 25 posts; duplicates by event id return the first result without using the cap. `503` when offline. Errors are fixed codes; error text is never echoed.

The cap resets on a process restart. It is a runaway guard on testnet, not a quota.

### `POST /api/execute` (`server/api/execute-route.ts`, M7, Hyperliquid testnet only)

- The audit POST guards, in the same order: same-origin only (`Origin` host must equal `Host`, so the proxy must pass `Host` through as above), offline gives 503 `not_configured`, `Content-Type: application/json`, body at most 4 KB, then fixed error codes only. Other methods get 405.
- Without `HL_TESTNET_AGENT_KEY` it answers 503 `not_configured` and never calls Hyperliquid. That is the intended production state unless Jian decides otherwise.
- With the key: it executes only an intent whose approval this same process recorded through `/api/audit` (the server shares one AuditService between the two routes), re-runs M6, enforces $500 per order and $2,000 per UTC day and one execution per intent, and posts one order to the pinned Hyperliquid testnet host. A restart forgets recorded approvals, so it needs a fresh intent.
- The ledger is `.midbook/m7-daily.json` under the working directory (gitignored); the service user must be able to write it. It persists the day's usage and executed intents across restarts. Execution needs one durable process with one ledger: on Vercel (`VERCEL=1`) `/api/execute` always answers 503 `not_configured`, because each function instance would keep its own day cap.
- The freeze flag is `m7-freeze.json` beside the ledger (`MIDBOOK_LEDGER_PATH`). `POST /api/freeze` freezes with no token; unfreezing needs `MIDBOOK_FREEZE_ADMIN_TOKEN` in the server env, sent as the `X-Midbook-Freeze-Token` header. If it is unset or blank, unfreeze over HTTP answers 403 `unfreeze_disabled`: stop `midbook-api`, delete `m7-freeze.json` (a missing file means not frozen), start it again.
- Before those checks it applies the explain origin allowlist (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, so a public deploy must set it) and a per-IP limit with its own counter: default 5 per 60 s, `MIDBOOK_EXECUTE_RATE_LIMIT` and `MIDBOOK_EXECUTE_RATE_WINDOW_MS` (invalid or 0 uses the default), keyed like explain (`MIDBOOK_TRUST_PROXY=1` uses the rightmost `X-Forwarded-For` hop). Disallowed origin gives 403 `forbidden`, over the limit 429 `rate_limited` with `Retry-After`; neither reaches the signer, the ledger or Hyperliquid. With the same-origin rule, the recorded-approval check and the ledger caps, those are its guards.

### `GET /api/quote` and `GET /api/ens` (`server/api/eth-read-route.ts`, M9 and M10, read-only)

Each request costs one (quote) or up to three (ENS) keyless `eth_call`s to `MIDBOOK_ETH_RPC_URL` or the public default, so on a public host they are guarded before any RPC call:

1. Origin allowlist: the explain allowlist (`MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`). A browser sends no `Origin` on a same-origin GET, so `Sec-Fetch-Site: same-origin` also passes (a page on another site cannot forge it). Otherwise 403 `forbidden`.
2. Per-IP limit, one counter per route, keyed like explain (`MIDBOOK_TRUST_PROXY`): quote default 30 per 60 s (`MIDBOOK_QUOTE_RATE_LIMIT`, `MIDBOOK_QUOTE_RATE_WINDOW_MS`), ENS default 60 per 60 s (`MIDBOOK_ENS_RATE_LIMIT`, `MIDBOOK_ENS_RATE_WINDOW_MS`; one request per watchlist row). Over the limit gives 429 `rate_limited` with `Retry-After`.
3. GET only (405). Query validation before the RPC: quote needs a known underlying (ETH only, else 404 `no_pool`) and a plain decimal amount (else 400 `invalid_amount`); ENS needs a 40-hex `address` (else 400 `invalid_address`) or `agent=1`.
4. Fixed error codes only (`rpc_failed` 502, `bad_response` 502), never RPC error text. Successful answers are cached in memory: quotes for 15 s, ENS names for 5 minutes. `MIDBOOK_AUDIT_OFFLINE=1` answers 502 `rpc_failed` without any RPC call.

No key, no signing, no approval, no swap.

## Logs

- Use journald (`journalctl -u midbook-bot`, `journalctl -u midbook-api`), or a file under a fixed absolute path with logrotate. Pick one; do not leave logs to wander in the checkout.
- Log lines must not include tokens, private keys, or raw message text. The bot's existing logs are type-only for accepted updates and callbacks (no chat text, no chat id for delivered demo alerts). The one exception to know about: with `TELEGRAM_OWNER_CHAT_ID` empty, the bot logs the chat ids it sees. Set the owner id and restart once you have it.
- Do not enable verbose request-body logging in nginx, Caddy or any wrapper. Do not put values on a command line (`ps` shows them); use `EnvironmentFile=`.
- Restrict journal and log access to the people who administer the box.

## Restarts and single instance (the bot)

The bot uses long polling (`getUpdates`), not a webhook, so exactly one poller may run.

- **Lock file** (`TELEGRAM_LOCK_FILE`, default `./.midbook-telegram.lock`): an exclusive pid file. A second poller exits with "Another Midbook Telegram poller is already running". A lock whose pid is dead or unreadable is stolen.
- **The default is cwd-relative.** A second process started from another directory would use a different lock file and miss the first one. Set an absolute path on the VPS (the env template does) and use the same value for every way the bot could be started, including manual runs.
- **Offset file** (`TELEGRAM_OFFSET_FILE`, default `./.midbook-telegram-offset`): the next `getUpdates` offset, written after each handled update, so a restart does not skip updates and replays at most the update that was in flight. Keep it somewhere that survives reboots, and use an absolute path.
- **Webhook cleared at startup.** The loop calls `deleteWebhook` before polling. If something else (another host, a leftover test process, a webhook set elsewhere) is also polling, Telegram answers HTTP 409 to one of them. 409 in the logs means a second consumer exists somewhere; find and stop it. Do not just restart in a loop.
- The unit uses `Restart=on-failure`. A start that fails because the lock is held exits non-zero and will be retried every `RestartSec`; that is correct while a genuine instance runs, but it is a sign to check for a stray manual `pnpm bot`.
- Never run `pnpm bot` by hand on the VPS while the service is up. Use `systemctl stop midbook-bot` first.

## Rollout order

1. Confirm what the box already has (OS, Node, pnpm, web server, firewall, domain). Write the findings down; do not assume.
2. Create the service user, checkout, `pnpm install`, `pnpm build`, and the root-owned env file (by hand).
3. Start the bot unit, check `journalctl`, confirm "Midbook Telegram bot started", and `/status` from the owner chat.
4. Put nginx or Caddy and TLS in front. Proxy to the API unit as described above.
5. Start the API unit (`pnpm build` first), set `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, proxy as described above, and run the checks below.

## Checks after a deploy

- `systemctl status midbook-bot` and `midbook-api` active; exactly one `tsx server/telegram/run.ts` process (`pgrep -af` for it); the lock file exists at the configured absolute path and holds that process's pid.
- Site loads over HTTPS; the HTTP side redirects.
- `GET /api/health` returns `{"ok":true,"commit":"…"}` with the deployed commit (liveness only: it checks no upstream); `GET /api/audit` returns JSON; `POST /api/explain` from the real site origin succeeds, from a different `Origin` returns 403, and a burst over the limit returns 429 with `Retry-After`; a spoofed leading `X-Forwarded-For` entry does not give a new bucket.
- With `HL_TESTNET_AGENT_KEY` unset (the default), a same-origin `POST /api/execute` returns 503 `not_configured`.
- No secret value appears in `journalctl` output or the nginx and Caddy logs.

## Rollback

Keep the previous built `dist/` (for example as a dated directory with a symlink the server points at) and know the previous git commit.

1. Static site: repoint the symlink at the previous `dist/`, or check out the previous commit and rebuild. Reload the proxy.
2. Bot and API: check out the previous commit, `pnpm install --frozen-lockfile`, `pnpm build`, then `systemctl restart midbook-bot midbook-api`.
3. Confirm: `GET /api/health` shows the previous commit; the bot is `active`; exactly one bot process holds the lock (pid in the lock file matches the running process; no stray poller); no 409s in the log.
4. Rolling back never involves funds: Phase 1 is read-only, the audit log is testnet-only, M7 execute is Hyperliquid testnet only (and off without `HL_TESTNET_AGENT_KEY`), and no mainnet trade or fund movement is part of any deploy step.

## Open items (unverified, to resolve on the box)

- VPS OS, Node and pnpm versions and install paths.
- Whether nginx or Caddy is installed, what its current config serves, and which one to use.
- The domain, DNS and the exact public origin to put in `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`.
- Firewall tooling and what the Hostinger panel exposes. This document makes no claim about hPanel.
- Service user name and checkout path (placeholders above).
- The units, the nginx config and the steps are untested: nothing has run on the VPS. Confirm the proxy passes `Host` and appends to `X-Forwarded-For` (`$proxy_add_x_forwarded_for`) and that `MIDBOOK_TRUST_PROXY=1` is set, as described above.
