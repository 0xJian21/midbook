Branch tg-audit-hcs in /workspace/midbook-tg-audit, based on origin/main (57f3ec0, includes #16, #18 and #20). Commit your own work with git in small commits (3 to 5). Never push, never touch the remote, never switch to or commit on main, never read, print or set any key or token, no .env files, no network (do not call Telegram, Hyperliquid or Hedera). Identity is already set (0xJian21): no Co-Authored-By or "Generated with" trailers. Stay in /workspace/midbook-tg-audit. Skip plugin setup. Check `ss -ltn | grep 5173` is empty and run Playwright with `CI=1`. Revert any docs/screenshots Playwright rewrites. Read CLAUDE.md, server/telegram/bot.ts, server/telegram/bot.test.ts, server/telegram/run.ts, src/lib/draft.ts, src/lib/audit/draftEvents.ts, src/lib/audit/audit.ts, src/lib/audit/postEvent.ts, server/hcs/service.ts, server/hcs/vite-plugin.ts, server/hcs/sdk-client.ts, server/hcs/config.ts.

## Goal
Wire Telegram approve and reject (and the existing drafted/denied emissions) to the same M4 `decideAndEmit` path *and* the same server-side HCS audit append that `/api/audit` uses, so a decision made in Telegram shows up in the app's audit log. Reuse existing code; do not fork the logic.

## Constraints
- Keep the M6 check and caps unchanged. Approving still only records a decision (`decide` / `decideAndEmit`). No execution, no trades, no `/exchange`, no signing.
- Owner-only checks stay exactly as they are.
- Do not import `server/` from `src/`. The hook lives under `server/telegram/` (and may import `src/lib/audit/*` and `server/hcs/service.ts`, as other server code already does).
- Do not post through the browser helper `postDraftEvent` (that is localStorage + `fetch("/api/audit")`). The bot is a separate Node process. Call `AuditService.post` (from `createAuditService`) with `toDraftAuditEvent(...)` — the same `AuditEvent` shape `/api/audit` already submits.
- Do not print, log or write Hedera keys or tokens. Unset or never read secret values in tests; inject a fake `AuditService` / `HcsClient`.
- No new webhook. Do not start `pnpm bot`.

## Design
- Add a small helper, e.g. `server/telegram/auditHook.ts`: `(service: AuditService, scope: "demo" | "live") => OnDraftEvent`. It maps with `toDraftAuditEvent(e, scope)` and `await service.post(event)`. Log only fixed phrases plus the kind / eventId: `Audit posted kind=approved` or `Audit post failed kind=approved error=not_configured` (no message body, no key, no URL). A post failure must not throw into the Telegram callback path (the decision is already recorded); catch and log.
- Scope is `"live"` for drafts from `pollOnce` / real `/status` hedges, and `"demo"` only for `sendDemoAlert`.
- In `run.ts`, construct `createAuditService` the same way the Vite audit plugin does (`createSdkClient(env)`, `resolveTopicId(env, readConfigTopicId())`, `now: () => new Date()`, `fetch`). If the service cannot be constructed (missing config / `HcsConfigError`), log `Audit not configured` once and pass a no-op or a service that returns `not_configured` — the bot still runs. Pass `onEvent` into `createBot`. This file stays short; put constructable wiring behind a tiny exported function so it can be unit-tested without executing run.ts (e.g. `makeTelegramAuditOnEvent`).
- `createBot` already accepts `onEvent` and already calls `decideAndEmit` and `onEvent({ type: "drafted", ... })`. Keep that. Tests should prove Telegram approve/reject go through `decideAndEmit` (status changes, denied drafts still cannot be approved) *and* that `service.post` is called with the exact event `toDraftAuditEvent` would produce, once per event, including denied drafts (kind `denied`).

## Tests (vitest, mocked service, no network)
- Approve and Reject on an allowed demo SOL draft: `decideAndEmit` applied, `service.post` called once with `toDraftAuditEvent({ type: "approved"|"rejected", draft }, "demo")` (or `"live"` if the test uses pollOnce). Compare the posted object to `toDraftAuditEvent` so a fork of the mapper would fail.
- A drafted (and a denied) event is also posted, same mapper.
- A second press / forged approve on a denied draft does not post again and does not change status.
- Owner-only: a non-owner callback does not post.
- `service.post` rejecting or returning `{ ok: false, error: "not_configured" }` is logged and does not prevent the Telegram reply (decision still recorded).
- Existing bot tests still pass. Do not weaken M6 tests.

## Docs
One short README or CLAUDE.md sentence: Telegram approvals post to the same HCS audit path as `/api/audit`. No new env names required (reuse existing Hedera / topic config).

## Finish
This prompt is already in the tree as docs/prompts/tg-audit-hcs.md — commit it first ("Record Telegram audit-hook prompt") if not already committed, and add AI_ATTRIBUTION.md rows (author "Claude Code"). Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, `CI=1 pnpm test`. Final message: test counts, commit list (`git log --format='%h %an <%ae> | %s' origin/main..HEAD`), anything unproven. Do not push, do not start the bot, and do not run `/pstack:interrogate` in this session (a follow-up TUI will).
