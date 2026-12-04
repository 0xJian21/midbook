# M7 hardening: server-held approval token, and guards on /api/execute

Two Medium findings from the M7 interrogate (see docs/PLAN.md M7 "Open"). Fix both, off the latest main, poteto-mode: simple code, subtract before adding, fix the root cause, no speculative abstractions. Read CLAUDE.md, server/api/audit-route.ts, server/api/execute-route.ts, server/api/explain-route.ts, server/explain-guard.ts, server/hcs/service.ts, server/execute/execute.ts, src/lib/audit/postEvent.ts, src/DraftCard.tsx and the Telegram audit hook first.

## 1. Approval token for `/api/audit` `approved`

Today `POST /api/audit` records a `draft_event` of kind `approved` from any same-origin POST, so a script could approve an intent no human looked at, or one that was never stated through this server. Fix it with a server-held, single-use approval token:

- When the server records a `drafted` event for an intent that M6 allows, it issues a random token (crypto.randomBytes, at least 128 bits) bound to that intent's base id and its exact fields (underlying, market, side, notional, scope), held only in server memory with a short TTL (10 minutes) and a size cap. It returns the token in that POST's response only. It is never returned by GET, never logged, never posted to HCS, never in an error.
- `denied` intents get no token. A `rejected` decision also consumes and invalidates the token.
- `POST /api/audit` with kind `approved` must carry that token (one field in the body or a header, your call; keep the HCS message schema unchanged: strip it before `service.post`). Missing, wrong, expired, already used, or bound to different fields: refuse with a fixed error code (e.g. 403 `approval_token_required` / `approval_token_invalid`) and post nothing. Compare in constant time.
- The browser keeps the token in memory with the intent and sends it only from the Approve click handler. If it is lost (reload), the intent must be stated again; say so in the UI with one short line.
- The Telegram path posts through the service in its own process, not through the HTTP route; leave it working and say why it is unaffected (owner chat id check). Execute's existing recorded-approval check stays.
- Be honest in docs: a token stops blind forged approvals and approvals of intents never stated through this server, but any script running in the same page could still click through. Do not claim it proves a human.

## 2. Guards on `/api/execute`

Add the same origin allowlist `/api/explain` uses and a per-IP rate limit, reusing `rateLimit()` and `clientIp()` from server/explain-guard.ts (its own counter map, MIDBOOK_TRUST_PROXY behaviour unchanged). Reuse the explain origin check instead of writing a new one; if that means extracting the allowlist check from `checkExplainRequest` into an exported function, do that. Settings: reuse `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` for the allowlist; the execute limit defaults to something strict (e.g. 5 per 60 s), with `MIDBOOK_EXECUTE_RATE_LIMIT` / `MIDBOOK_EXECUTE_RATE_WINDOW_MS` only if that is genuinely simpler than reusing explain's settings; document whichever you choose. Both the dev plugin and the prod server must get the guard (one shared route module). Refused requests never reach the signer, the ledger or Hyperliquid.

## Tests

Vitest:
- approved without a token, with a wrong, reused, expired or field-mismatched token, or for a denied intent: refused, nothing posted.
- The happy path: drafted, then approved with the token, then execute.
- The token never appears in logs, GET responses or the HCS message.
- `/api/execute`: 403 from a disallowed origin, 429 with Retry-After over the limit, and trust-proxy keying. Cover both the dev route and `server/prod.test.ts`.

Update the existing e2e mocks and specs so `pnpm test` stays green. Update README, docs/PLAN.md (M7 Open item now fixed, with the honest caveat), docs/DEPLOY.md and .env.example (names only), and add AI_ATTRIBUTION rows (Author: Claude Code).

## Rules

Small commits as 0xJian21 <75770793+0xJian21@users.noreply.github.com>, no trailers. Never push, never touch main, never rebase or force-push, never read .env or print env, never call Hyperliquid, Hedera, OpenRouter or Telegram (mock everything). Run `pnpm typecheck && pnpm lint && pnpm build && CI=1 pnpm test`, make it green, then `git checkout -- docs/screenshots`. Finish with: design summary, commits, test counts, anything not done.
