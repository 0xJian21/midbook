Follow-up on M5 in /workspace/midbook-m5 on branch m5-telegram (HEAD is 8107524). Commit your own work with git in small commits (3 to 6). Never push, never touch the remote, never switch to or commit on main, never read, print or set any key or token, no .env files, no network (do not call Telegram or Hyperliquid). Identity is already set (0xJian21): no Co-Authored-By or "Generated with" trailers. Stay in /workspace/midbook-m5. Skip plugin setup. Check `ss -ltn | grep 5173` is empty and run Playwright with `CI=1`. Revert any docs/screenshots Playwright rewrites. Read CLAUDE.md, server/telegram/run.ts, server/telegram/api.ts, server/telegram/bot.ts, server/telegram/bot.test.ts, server/telegram/api.test.ts, server/telegram/fakeTelegram.ts.

## Context (do not "fix" the VM; fix the bot)
A reply reached Jian about 4 minutes late just before 12:37 MYT. Evidence already gathered: the box froze/forked (dmesg "crng reseeded due to virtual machine fork" at 12:34:01 and 12:37:35; balloon OOM). Bot log (UTC): getUpdates failed at 04:33:21Z (retry 1s), then a 4.5-minute gap, then getUpdates failed at 04:37:53Z (retry 2s). No webhook is set (getWebhookInfo url empty, pending 0). A single getUpdates consumer is on this box now. run.ts still has bugs we must fix: offset starts at 0 and is not persisted; getUpdates errors are swallowed so a 409 cannot be distinguished from a timeout; there is no single-instance lock; a slow /status (await fetchPortfolio up to 15s) holds the getUpdates loop and delays the next long poll. Do not add HCS wiring. Do not start `pnpm bot`.

## 1. Persist getUpdates offset
Extract a small pure helper, e.g. `server/telegram/offset.ts`, used by run.ts:
- `loadOffset(path): number` — missing, empty, or non-integer/negative file => 0.
- `saveOffset(path, n)` — atomic write (write temp + rename) of a decimal integer.
Default path from `TELEGRAM_OFFSET_FILE` or `./.midbook-telegram-offset` (must be gitignored). After each update is accepted, set offset = update_id + 1 and persist. Load on startup so a restart neither replays confirmed updates nor skips unseen ones. Prefer persist-after-successful-handle (at-least-once: a crash mid-handle may replay that one update; decide() is already idempotent). Tests: missing/corrupt file, round-trip, only integer >= 0 accepted.

## 2. Single-instance lock
Extract `server/telegram/lock.ts`: acquire an exclusive lock on a pid/lock file (`TELEGRAM_LOCK_FILE` or `./.midbook-telegram.lock`, gitignored). If another live process holds it, throw or return a clear failure so run.ts can exit 1 and log "Another Midbook Telegram poller is already running" (no path that includes a token, no pid spam required). A stale lock from a dead pid must be stealable. Tests: second acquire fails while held; release then acquire works; stale lock from a dead pid is stolen.

## 3. deleteWebhook on startup; classify getUpdates errors
In `api.ts` add `deleteWebhook()` (POST, same URL-stripping error rule as other methods). run.ts calls it once before the getUpdates loop and logs "No webhook" or "Cleared a webhook" without printing any URL. If deleteWebhook itself fails, log "deleteWebhook failed" and continue to getUpdates (fail-open so a Telegram blip does not block the bot).
When getUpdates throws, log the error message (already "Telegram getUpdates returned HTTP 409" / "request failed") so a 409 is visible, still never the URL or token. Add a test that a 409 surface as HTTP 409 and that deleteWebhook is called.

## 4. Do not let the HL alert poll or a slow /status block getUpdates
- Keep `pollAlerts` on its own timer; never await it inside the getUpdates loop.
- In the getUpdates loop, advance and remember offset, kick off `handleUpdate` for the batch, and resume long-polling without waiting for a /status Hyperliquid fetch to finish. Still catch per-update errors and log "Update handler failed". Bound in-flight handles (e.g. await the previous batch before starting another, or a small queue) so a flood cannot grow without limit.
- Log, with no chat id and no message text: `Update received type=message` or `type=callback_query` (or `type=other`) when an owner update is accepted; keep `Answered /status`; add `Answered callback` after a callback is handled. Existing ISO timestamps on log lines are how we measure latency.

Extract a testable `runPollLoop` (or similar) if that is the only way to unit-test (3) and (4) without executing run.ts. run.ts should stay short.

## 5. Docs and gitignore
.gitignore the default lock and offset files. .env.example: TELEGRAM_OFFSET_FILE, TELEGRAM_LOCK_FILE (optional, never VITE_). One short README or CLAUDE.md sentence: one poller, lock file, persisted offset, long polling (no webhook), `pnpm bot`.

## Finish
This prompt is already in the tree as docs/prompts/m5-bot-reliability.md — commit it first ("Record M5 bot-reliability prompt") if it is not already committed, and add AI_ATTRIBUTION.md rows (author "Claude Code"). Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `CI=1 pnpm test`. Final message: test counts, commit list (`git log --format='%h %an <%ae> | %s' 8107524..HEAD`), anything unproven. Do not push and do not start the bot.
