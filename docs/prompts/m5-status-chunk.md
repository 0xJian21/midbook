Follow-up on M5 in /workspace/midbook-m5 on branch m5-telegram (HEAD is 67c300d). Commit your own work with git in small commits (2 to 4). Never push, never touch the remote, never switch to or commit on main, never read, print or set any key or token, no .env files, no network (do not call Telegram or Hyperliquid). Identity is already set (0xJian21): no Co-Authored-By or "Generated with" trailers. Stay in /workspace/midbook-m5. Skip plugin setup. Check `ss -ltn | grep 5173` is empty and run Playwright with `CI=1`. Revert any docs/screenshots Playwright rewrites. Read CLAUDE.md, server/telegram/status.ts, server/telegram/status.test.ts, server/telegram/bot.ts, server/telegram/bot.test.ts, server/telegram/run.ts, server/telegram/fixtures.ts, src/lib/demo.ts.

## 1. Chunk /status so each Telegram message stays under 4096 characters
Telegram rejects messages over 4096 characters. A large portfolio currently fails the send and the user gets no reply.

- Add a pure `chunkText(text: string, max = 4096): string[]` in `status.ts` (export it). Pack on line boundaries (`\n`). Each chunk must be non-empty and `chunk.length <= max`. If a single line is longer than `max`, hard-split that line (do not drop content, do not throw, do not send a chunk over `max`).
- In `bot.ts` `/status` success path, send `chunkText(formatStatus(...))` as sequential `sendMessage` calls (same chat, no keyboard). If a later chunk's send fails, do not pretend the whole reply arrived; let the error bubble to the existing handler. Existing short replies stay a single message.
- Tests (vitest):
  - A status built from many groups (enough to exceed 4096, e.g. 80+ cloned groups with distinct underlyings) is sent as 2+ messages, every payload `<= 4096`, and concatenating the chunks (joining with `\n` if you strip trailing breaks, or however you split) retains every group heading / does not drop a group.
  - A single line longer than 4096 is split/trimmed into chunks each `<= 4096` and does not throw.
  - A short status is still one message.
  - Assert the bot used `chunkText` (spy or inspect the fake Telegram's recorded sendMessage calls).
- Do not change the short-status wording. No HCS wiring.

## 2. One-shot demo drift alert, gated by env
The running `pnpm bot` process must be able to send exactly one demo-fixture drift draft on startup so Approve/Reject buttons work (drafts live in that process's memory).

- `createBot` returns `sendDemoAlert(): Promise<void>` (or similar). It uses `DEMO_PORTFOLIO` from `src/lib/demo.ts` (the under-cap SOL drift that shows Approve and Reject), `draftHedgeFix`, and the existing `postDraft` path. The message must be clearly labelled `Demo data` (use `DATA_SOURCE_LABEL.demo`, never "Live"). One draft only, to the owner chat, with Approve and Reject when the SOL fix is allowed. If the owner id is unset, it is a no-op (no send).
- In `run.ts`, if `TELEGRAM_DEMO_ALERT` is exactly `"1"`, call it once after the bot is constructed and before the polling loop, then continue normally. Default is off. Missing or any other value: do not send.
- Tests: the demo message contains "Demo data", includes Approve and Reject, uses the demo SOL draft (notional under the cap), and is not sent when the owner is unset. A second call in the same process may be a no-op or allowed; run.ts must call it at most once.
- `.env.example`: add `TELEGRAM_DEMO_ALERT=` with a comment that it is a one-shot test hook, default off, never a VITE_ name.

## Finish
This prompt file is already in the tree: commit it first ("Record M5 status-chunk prompt") and add AI_ATTRIBUTION.md rows (author "Claude Code") for the prompt and for changed/new files. Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `CI=1 pnpm test`. Final message: test counts, commit list (`git log --format='%h %an <%ae> | %s' 67c300d..HEAD`), anything unproven.
