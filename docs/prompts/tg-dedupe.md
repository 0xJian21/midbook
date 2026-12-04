Branch tg-dedupe in /workspace/midbook-tg-dedupe, based on origin/main (b6b2acc, includes M5). Commit your own work with git in small commits (3 to 5). Never push, never touch the remote, never switch to or commit on main, never read, print or set any key or token, no .env files, no network (do not call Telegram or Hyperliquid). Identity is already set (0xJian21): no Co-Authored-By or "Generated with" trailers. Stay in /workspace/midbook-tg-dedupe. Skip plugin setup. Check `ss -ltn | grep 5173` is empty and run Playwright with `CI=1`. Revert any docs/screenshots Playwright rewrites. Read CLAUDE.md, server/telegram/pollLoop.ts, server/telegram/pollLoop.test.ts, server/telegram/lock.ts, server/telegram/lock.test.ts, server/telegram/run.ts, server/telegram/bot.ts.

## Root cause already found (fix this, do not hunt for a second live process)
Jian got two Telegram replies to one message. Evidence from a single poller, single log `/workspace/midbook-bot-logs/bot.log` (one "started" line, no second process writing this file):

```
05:11:53.068Z Update received type=message
05:11:54.409Z Answered /status
05:11:54.471Z Update received type=message   // 62ms after the first reply
05:11:55.905Z Answered /status
```

The same pair repeated at 05:15:51–05:15:54. The old 9:14 log (`/workspace/midbook-logs/midbook-bot.log`) was not written after 12:54 and did not answer at 13:11. This is not two process trees.

The bug is in `runPollLoop` (`pollLoop.ts`): to avoid blocking, the loop long-polls again at the *same* offset while a /status is in flight (offset is only saved after handle). When handle finishes it does `inFlightIds.delete(update.update_id)`. The in-flight `getUpdates(oldOffset)` then returns the *same* update_id, it is treated as fresh, and `/status` is answered again.

## 1. Idempotent dedupe by update_id
- Skip any update whose `update_id` is strictly less than the persisted/current offset (i.e. `update_id + 1 <= offset`).
- Keep an in-memory `seen` set of update_ids that have been accepted or handled in this process. Do **not** delete an id from `seen` after handle (that delete is the bug). A Set of numbers is fine; no need to bound it for the hackathon.
- The same `getUpdates` payload delivered twice, or a second poll that returns the same update after the first handle has finished, must call `handleUpdate` (and send a reply) only once.
- Tests (vitest, use the existing pollLoop test helper):
  - The exact race above: first poll returns `upd(5)`, handle is gated; second poll also returns `upd(5)` after the first handle completes (or the second poll is already in flight and returns after completion). `handleUpdate` is called once, `saveOffset` once.
  - A new higher `update_id` after that is still handled.
  - An update_id below the loaded offset is never handled.

## 2. Single-instance lock held by the Node process, re-checked
The pidfile in `lock.ts` closes the fd after write, so a restored or second starter can race, and the default path `./.midbook-telegram.lock` is cwd-relative, so two starters with different env/cwd would not collide.
- The lock must be acquired and *held* by the actual Node process in `run.ts` (an open file descriptor, not only the shell `flock` in run.sh). Use `fs.openSync` and keep the fd open, and apply an exclusive `flock` on that fd. If adding a dependency is required, prefer a tiny well-known package, otherwise a small helper that calls the Linux flock syscall (Node has no built-in flock; a short `node:ffi`/`koffi` is heavier than needed — a small `fs` + `child_process` is also wrong because the lock must live in *this* process). Recommended: keep the fd open and use the `fs-ext` package only if already present; otherwise implement via `node:os` no; the clean zero-dep option on Linux is to use `fs.openSync(lockPath, 'w')` and write the pid, keep the fd open, and take an exclusive lock with a tiny inline `napi`-free approach: use `node:fs` `FileHandle` plus this `flock` via `node:child_process` is invalid. Use the `proper-lockfile` package only if you must. Prefer: add a 20-line `advisoryLock(fd)` using `node:fs` and the `fcntl` F_SETLK via a one-file wasm-free trick — actually the simplest zero-dep portable approach in this repo: open the file, `fs.writeSync` the pid, **do not close the fd**, and use `import { constants } from 'node:os'` no.

  Do this: use `openSync(path, 'a+')`, `writeSync` pid, keep fd open, and bind an exclusive Unix domain socket at `${path}.sock` from the same Node process (`net.createServer().listen({ path, exclusive: true })`). A second process gets EADDRINUSE. If the sock file is stale (no process), unlink and retry once. `release()` closes the server and unlinks. This lock dies with the process and survives a "pidfile is stale" confusion.

- Re-check on each poll-loop iteration (or on a short interval) that this process still owns the lock; if not, log "Lost the poller lock, exiting" and exit the loop (run.ts exits).
- Default lock path should be absolute if `TELEGRAM_LOCK_FILE` is unset: `/workspace/midbook-bot-logs/poller.lock` when that directory is writable, otherwise `~/.midbook-telegram.lock` (not a cwd-relative path). Keep `TELEGRAM_LOCK_FILE` override.
- Tests: second `acquireLock` on the same path refuses (throws LOCK_HELD_MESSAGE) while the first is held; after `release()` a second acquire works; a stale sock/file with no live holder is stolen. The existing "second instance refuses to start" behavior in run.ts stays (exit 1, same log line).

## 3. Docs
One short note in README or CLAUDE.md: one Node poller, lock held by the process, update_id dedupe. Do not start `pnpm bot`. No HCS work in this PR.

## Finish
This prompt is already in the tree as docs/prompts/tg-dedupe.md — commit it first ("Record Telegram dedupe prompt") if not already committed, and add AI_ATTRIBUTION.md rows (author "Claude Code"). Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `CI=1 pnpm test`. Final message: test counts, commit list (`git log --format='%h %an <%ae> | %s' origin/main..HEAD`), anything unproven. Do not push and do not start the bot.
