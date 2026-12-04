# /api/explain rate limit and origin check (pre-deploy, PLAN M12)

Work in `/workspace/midbook-explain-guard` on branch `explain-guard`, which starts at `origin/main` (`f9fdcac`, PR #12 merged). Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on `main`, never rebase or force-push, never read, print or set any key or token, no `.env` files (update `.env.example` with names only), no network except what `pnpm` needs for local tests. Identity is already set (`0xJian21 <75770793+0xJian21@users.noreply.github.com>`): no Co-Authored-By or "Generated with" trailers. Stay in this worktree only. Skip any plugin setup.

This file (`docs/prompts/explain-guard.md`) is already in the tree and already recorded in `AI_ATTRIBUTION.md`. Do not amend that first commit. Start from a clean tree.

Read `CLAUDE.md`, `server/explain.ts`, `server/explain.test.ts`, `server/vite-plugin.ts`, `.env.example`, `docs/PLAN.md` (M12 pre-deploy checklist), and `AI_ATTRIBUTION.md` before changing anything.

## Goal

The M12 pre-deploy checklist item: `/api/explain` needs a rate limit and an origin check before any public deploy. Keep it simple.

1. An in-memory per-IP rate limit that returns **429**.
2. An allowlisted Origin/Referer check that returns **403**.
3. Configure both through env with sensible defaults, and make localhost work in dev and tests.

## Design (follow this; do not invent a framework)

Extract a small, framework-agnostic module, e.g. `server/explain-guard.ts`, with unit tests in `server/explain-guard.test.ts` (Vitest already includes `server/**/*.test.ts`). The Vite plugin in `server/vite-plugin.ts` must run the guard **before** `handleExplain`, so rejected requests never call the model. Do not put the guard inside `handleExplain` (that function takes a body, not headers). Do not add a Hedera/Hyperliquid/Telegram dependency. Do not add an npm rate-limit package; a few lines of in-memory state is enough.

### Origin / Referer (403)

- If `Origin` is present, check that exact origin against the allowlist. Do not fall through to `Referer` when `Origin` is present and wrong.
- If `Origin` is missing, fall back to the origin of `Referer` (scheme + host + port only; ignore the path).
- If both are missing, or the chosen value is not on the allowlist, return 429? No: return **403** with a JSON body like `{ "error": "Origin not allowed." }`. Do not call `handleExplain`.
- Env: `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`, a comma-separated list of exact origins (e.g. `https://midbook.example`).
- Default when unset or empty: allow only `http` and `https` origins whose host is `localhost` or `127.0.0.1`, any port. This makes Vite dev (`5173`), preview (`4173`), and Playwright (`http://127.0.0.1:5173`) work with no extra env. A public deploy must set the env to the real site origin(s); the safe default will 403 all non-local traffic.
- Trim entries. Ignore empty entries. Compare exact origin strings (scheme, host, port). `http://localhost:5173` is not `https://localhost:5173` and is not `http://localhost`.
- Do not allow `null`, `file://`, or wildcard `*` as a way to disable the check. If someone sets the env, the localhost default no longer applies unless they also list localhost origins.

### Rate limit (429)

- After the origin check passes, apply an in-memory fixed-window (or sliding-window) limit per client IP.
- Env: `MIDBOOK_EXPLAIN_RATE_LIMIT` (max requests per window, default **30**) and `MIDBOOK_EXPLAIN_RATE_WINDOW_MS` (window length, default **60000**). Invalid or empty values use the defaults. `0` or negative is invalid (use the default), so the limit cannot be turned off by accident.
- Client IP: first `X-Forwarded-For` hop if present (trim it), else the socket/remote address. Normalize `::ffff:127.0.0.1` to `127.0.0.1`. If no IP can be determined, treat it as a single `"unknown"` bucket (still limited).
- Over the limit: return **429** with a JSON body like `{ "error": "Rate limit exceeded." }` and a `Retry-After` header in seconds. Do not call `handleExplain`. The request still counts (already over).
- Store the counters in a module-level `Map`. Process restart resets them; that is fine. Export a `resetExplainGuardForTests()` (or equivalent) so tests can reset state. Do not evict in a way that leaks unbounded keys forever: drop expired windows when you see them, or cap the map in a simple way.
- Different IPs do not share a budget.

### Wire-up

In `server/vite-plugin.ts`, before reading the body / calling `handleExplain`:
- Run the origin check on `Origin` / `Referer`.
- Run the rate limit with the request IP and the env already loaded the same way as today (`loadEnv` + `process.env`).
- On 403 or 429, `send()` the JSON and return. Set `Retry-After` on 429.
- Keep 405 for non-POST, and keep the existing body-size / JSON behaviour for requests that pass the guard.
- Load the new env names the same way as `OPENROUTER_API_KEY` (server-side only, never a `VITE_` name, never `define`).

Export the guard helpers so tests can call them with plain header/env/IP inputs and do not have to boot Vite. A thin `checkExplainRequest({ origin, referer, ip, env, now }) -> { status, json, headers? }` (names up to you) is enough.

## Tests (write tests first, then the implementation; tests in their own first commit after this prompt)

Cover at least:

- Localhost Origin on any port (`http://localhost:5173`, `http://127.0.0.1:4173`, `https://localhost:9999`) is allowed when the env is unset/empty; `http://evil.example` is 403.
- When the env is set to `https://midbook.example`, that Origin is allowed; `http://localhost:5173` is 403 unless it is also listed; a wrong Origin is 403 even if Referer is allowlisted.
- Missing Origin falls back to Referer origin (path ignored). Both missing is 403. `file://` and `null` are 403.
- Rate limit: the Nth request in the window from the same IP is allowed; the (N+1)th is 429 with Retry-After; a different IP is still allowed; after the window elapses (inject `now`), the first IP is allowed again. Use a small limit/window via env in the test.
- Invalid env values fall back to defaults.
- IPv6-mapped IPv4 is normalized so `::ffff:127.0.0.1` and `127.0.0.1` share a budget.
- The Vite plugin path: a unit test that the middleware/guard is invoked is enough if you keep the check in a testable function; you do not need to boot Vite. Do not add a Playwright test that depends on a live OpenRouter key. Existing `e2e/explain.spec.ts` mocks `/api/explain` in the browser and must still pass unchanged.

## Docs

- Update `.env.example` with the three new names only (no values that look like real origins/keys beyond a short comment example). Comments: production must set `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS`; defaults are localhost-only, 30 requests / 60s.
- Update `CLAUDE.md` (the Explain env bullet) to mention the new names, still server-side only.
- In `docs/PLAN.md` M12 pre-deploy checklist, mark the item done with a short status note: implemented on branch `explain-guard`, awaiting review and merge; not a public deploy.
- `AI_ATTRIBUTION.md`: one row per new file (author "Claude Code"), a prompts entry for `docs/prompts/explain-guard.md` (already present — do not duplicate the prompt row if it is already there), and update notes on changed files where a row exists. Add the row in the same commit as each new file.
- Update README only if it already documents `/api/explain` env names.

## Finish

Run `pnpm typecheck`, `pnpm lint`, `pnpm build`, and `CI=1 pnpm test` (if port 5173 is already bound, do not reuse another worktree's server: wait or fail plainly). After the build, run `grep -rl -E "OPENROUTER|sk-or" dist; echo "exit=$?"` and report the result (expect no matches, exit=1).

Final git state: clean tree, all committed, author and committer 0xJian21, no trailers. Do not push. Print `git log --format='%h %an <%ae> | %cn <%ce> | %s' origin/main..HEAD` at the end.

Final message: the env names and defaults, how localhost is allowed, test counts (vitest and Playwright), the dist grep result, commit list, anything unproven.
