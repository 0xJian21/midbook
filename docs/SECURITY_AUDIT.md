# Midbook security audit

Date: December 2026 (hardening sprint). Branch `security-audit-hardening`, based on `71f8e77`.

## Scope

- `server/`: every HTTP route (`server/api/`, `server/mcp/http.ts`), the prod server (`server/prod-server.ts`, `server/prod.ts`), static serving (`server/static.ts`), the Vercel handler (`server/vercel.ts`, `scripts/vercel-build.mjs`), shared guards (`server/explain-guard.ts`, `server/read-capped.ts`), news, Polymarket, ENS, DeFi, chat agent, MCP, Telegram bot.
- `src/`: rendering of untrusted data (RSS, Polymarket, LLM, ENS), links, browser storage, env names.
- `scripts/`, `package.json`, `pnpm-lock.yaml`.
- The execution path (`server/execute/`, `server/hl/`, `server/api/execute-route.ts`, `server/api/approval-tokens.ts`, the approval logic in `server/api/audit-route.ts`, M6 caps and freeze) was read and reviewed but not changed. Findings there are marked `Open: execution PR (PR B)`.

## Method

- Code reading of every area above, split by area (server boundaries, frontend, Telegram/MCP/secrets).
- `pnpm audit` and `pnpm audit --prod` before and after the dependency changes.
- Each fix has a Vitest behavior test that fails on the old code and passes on the new.
- The new headers were checked on `pnpm build && pnpm start` with curl and headless Chromium on `/`, `/app`, `/app/portfolio` and `/app/settings`. All four pages rendered and the console showed no CSP or Permissions-Policy errors.
- No secrets were read, no `.env` file was opened, no orders were placed, no live scripts were run.

## Findings

| ID | Severity | Area | File:line | Root cause | Fix | Status |
|----|----------|------|-----------|------------|-----|--------|
| SA-01 | Critical (advisory) | Dependencies | `pnpm-lock.yaml` (`@hashgraph/sdk` > `protobufjs@8.0.0`) | `@hashgraph/sdk@2.81.0` pins `protobufjs` 8.0.0 exactly. That version has 13 advisories, including GHSA-xq3m-2v4x-88gg (code execution) and several DoS ones. Reachability is low: the SDK only encodes our own HCS messages and decodes Hedera node replies, on the server. | `pnpm.overrides` `protobufjs@>=8.0.0 <8.8.0` → `~8.8.1` (a minor bump in the same major). Checked with the HCS unit tests and an offline `TopicMessageSubmitTransaction` toBytes/fromBytes round trip. | Fixed in this PR |
| SA-02 | High (advisory) | Dependencies | `pnpm-lock.yaml` (`@hashgraph/sdk` > `@grpc/grpc-js@1.12.6`) | Pinned exactly by the SDK. GHSA-5375-pq7m-f5r2, GHSA-99f4-grh7-6pcq, GHSA-m9gg-hp2v-232j and GHSA-f596-whhp-79r4 apply. We use gRPC as a client only (no gRPC server), so most of these are not reachable. | Override `@grpc/grpc-js@>=1.12.0 <1.13.6` → `~1.13.6` (minor). | Fixed in this PR |
| SA-03 | High (advisory) | Dependencies | `pnpm-lock.yaml` (`viem` > `isows` > `ws@8.21.0`) | GHSA-37g9-w4hg-h9qr (memory DoS through automatic pong replies). Not reachable: we only use viem's HTTP transport, and `ws` is never loaded in the browser. | Override `ws@>=8.0.0 <8.23.0` → `^8.23.1` (minor). | Fixed in this PR |
| SA-04 | High (advisory) | Dependencies | `pnpm-lock.yaml` (`@privy-io/react-auth` > `@walletconnect/ethereum-provider` > `@reown/appkit-wallet` > `zod@3.22.4`) | GHSA-mrhx-c7xc-m3w5 (memory exhaustion on oversized constrained collections). The only patched line is `zod >=4.6.6`, a major bump that `@reown/appkit-wallet` pins against. This only runs in the browser, validating wallet-provider messages, so the worst case is a stalled tab of the user's own session. | Not fixed: needs a Privy/Reown release on zod 4. Re-run `pnpm audit` when bumping `@privy-io/react-auth`. | Open: documented |
| SA-05 | Low (advisory) | Dependencies | `pnpm-lock.yaml` (`@hashgraph/sdk` > `@ethersproject/signing-key` > `elliptic@6.6.1`) | GHSA-848j-6mx2-7j84 ("risky implementation"). No patched version exists. It is only used by the server-side Hedera SDK, with the testnet operator key. | None available. | Open: documented |
| SA-06 | Medium | Chat (LLM spend) | `server/api/chat-route.ts:127` | The per-session token cap was keyed on `ip|sessionId`, and the client picks `sessionId`. A new id per request reset the 40,000-token cap, so only the rate limit (12/min) bounded OpenRouter spend. Also, `used` was read before the model ran and written after it, so parallel turns on one session could each spend the full remaining budget. | The budget is now the smaller of the session cap and a per-IP cap per UTC day (`MIDBOOK_CHAT_IP_TOKENS`, default 200,000). It is reserved before the model runs and settled to the real use afterwards. Totals stay bounded (5,000 keys). Tests: `server/api/chat-route.test.ts` ("token caps"). | Fixed in this PR |
| SA-07 | Low | Headers | `server/prod-server.ts:96`, `server/security-headers.ts` | Security headers were set only by the static handler. `/api` replies had no `nosniff`, and nothing sent `frame-ancestors` or `Permissions-Policy`. | One header set on every prod response: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'` (these directives load nothing, so the app cannot break), and `Permissions-Policy: camera=(), microphone=(), geolocation=()`. This also covers `/api/execute` replies (headers only). Test: `server/prod.test.ts`. | Fixed in this PR |
| SA-08 | Low | Vercel parity | `scripts/vercel-build.mjs:29`, `scripts/vercel-config.ts` | On Vercel the static files are served by the platform from `config.json` routes, which set no headers. The deployed pages therefore had no `X-Frame-Options` or `nosniff`, unlike `pnpm start`. | The first route adds the same `SECURITY_HEADERS` to every path (`continue: true`). Test: `scripts/vercel-config.test.ts`. Not verified on a live deploy (no deploy in this sprint). | Fixed in this PR |
| SA-09 | Low | MCP JSON-RPC | `server/mcp/rpc.ts:14` | A batch array passed the HTTP object check and came back as a silent 204. An invalid request without an `id` was also dropped. Object or array `id`s were echoed back, and non-object `params` became `{}`. | `handleMcpRequest` takes `unknown` and answers -32600 Invalid Request (with `id: null` unless the id is valid) for batches, a bad `jsonrpc`/`method`/`id`, or non-object `params`. This applies to both HTTP and stdio. Tests: `server/mcp/mcp.test.ts`. | Fixed in this PR |
| SA-10 | Low | Frontend storage | `src/lib/signals/feed.ts:50`, `src/lib/chatStore.ts:128` | The cached signals feed (sessionStorage) and stored chat trends turns (localStorage) were rendered as links and images without the URL checks a fresh reply goes through. This is only exploitable by someone who can already write same-origin storage, and React 19 also blocks `javascript:` hrefs. | `lastFeed()` runs stored items back through `isItem`, `parseMarket` and `parseToken`. A stored trends turn must have suggestions whose market passes `parseMarket`. Tests: `src/lib/signals/feed.test.ts`, `src/lib/chatStore.test.ts`. | Fixed in this PR |
| SA-11 | Low | Execution caps on Vercel | `server/prod-server.ts:86` | On Vercel the M7 ledger (day cap and executed-intent list) lives in each function instance's `/tmp`. The day cap is therefore per instance, not per deployment. It still fails closed across instances for a given intent, because approvals and approval tokens are also per process. Testnet only. | Proposed in `exec-findings` (PR B): refuse `/api/execute` on Vercel unless execution is explicitly enabled for a single durable instance. | Open: execution PR (PR B) |
| SA-12 | Low | Chat tool errors | `server/chat/agent.ts:332` | A failed tool sends `e.message` (clipped to 120 chars) to the browser and the model. A JSON parse error from a public upstream (Hyperliquid info) can carry a fragment of that body. No secret is involved: the OpenRouter key is never part of a tool error. | Proposed: map tool failures to fixed codes. Left for a chat-focused change because the current messages are part of the UX. | Open: documented |
| SA-13 | Low | Chat | `server/api/chat-route.ts:145` | When the client disconnects, the model loop keeps running (up to 6 rounds, within the reserved budget). | Proposed: abort on `res.on("close")` and pass the signal to the model and tool fetches. The spend is now bounded by SA-06. | Open: documented |
| SA-14 | Low | Telegram | `server/telegram/pollLoop.ts:38`, `server/telegram/bot.ts:79` | The `seen` update-id set is never pruned, and each message from a stranger writes one log line (chat id and type only). Both are bounded in practice by Telegram's delivery rate, and nothing sensitive is logged. | None. A safe prune would drop ids below `offset`. | Accepted |
| SA-15 | Info | Chat upstream bodies | `server/chat/agent.ts:132`, `:274` | Hyperliquid and OpenRouter replies are read with `res.json()` and no byte cap. Both are fixed, trusted hosts with 10 s / model timeouts. | Proposed: `readCapped` before parsing. | Open: documented |
| SA-16 | Info | CSP | `server/security-headers.ts` | There is no `script-src`/`connect-src`/`style-src` policy. The built bundle talks to Privy (`auth.privy.io`), WalletConnect/Reown (`*.walletconnect.org`/`.com`, `fonts.reown.com`, `pulse`, `verify`, `rpc`), Hyperliquid, and the RPC endpoints viem knows. A restrictive policy needs a tested allowlist (Report-Only first). | Follow-up: ship `Content-Security-Policy-Report-Only` with an allowlist, check it on the live URL, then enforce. | Open: documented |
| SA-17 | Info | Rate limits on Vercel | `server/explain-guard.ts:47` | Per-IP limits key on the socket address unless `MIDBOOK_TRUST_PROXY=1`. On Vercel without it, visitors may share one bucket. This was not verified on Vercel (no env access in this sprint). | Check the Vercel project env. Set `MIDBOOK_TRUST_PROXY=1` only where the proxy appends the client IP as the rightmost `X-Forwarded-For` hop. | Open: documented |
| SA-18 | Info | MCP | `server/mcp/http.ts:54` | `POST /api/mcp` has no origin check (agent clients send none) and shares `MIDBOOK_EXPLAIN_RATE_*` with explain. The tools are read-only. | None. | Accepted |
| SA-19 | Info | Dev server | `server/mcp/vite-plugin.ts:13` (and the other dev plugins) | Dev middlewares drop the handler promise. An unexpected throw is an unhandled rejection in `pnpm dev` only. | None (dev only, same pattern across plugins). | Accepted |
| SA-20 | Info | News cache | `server/api/news-route.ts:30` | Article cache keys include any query string, and the cache clears fully at 200 entries. Varying the query costs one upstream fetch per request, still bounded by the per-IP news limit and the host allowlist. | None. | Accepted |
| SA-21 | Info | Frontend | `src/PredictionHedge.tsx:40` | `POLYMARKET_URL` checks only the `https://polymarket.com/` prefix, which is safe because scheme and host are pinned. The stricter `MARKET_URL` lives in `src/lib/signals/polymarket.ts`. | None. | Accepted |
| SA-22 | Medium | Emergency freeze | `server/execute/freeze.ts`, `server/api/freeze-route.ts`, `server/execute/execute.ts` | The M6 freeze existed only as browser-side policy state, so the server never saw it (issue #39 item 3). Now `/api/execute` reads a persisted freeze file first and answers 423 `frozen` before any approval, ledger, signer or exchange call; a frozen refusal consumes nothing. Missing file = not frozen (ledger convention); unreadable, corrupt or invalid file = frozen. `GET`/`POST /api/freeze` use the execute guards (origin allowlist, per-IP limit, 4 KB cap, strict body). The console fails closed when the server is unreachable. | Closed (testnet execute path). Residual risks: (1) anyone who passes the origin guard can unfreeze, and there is no per-intent token to reuse for a global flag, so unfreeze has no stronger proof until session identity exists (Option C); (2) on Vercel the file is in `/tmp` and per instance, like the ledger, so a freeze there is not global (execute is not configured on the production deploy); (3) `pnpm hl:close` (operator, reduce-only) ignores the freeze. | Closed: residual risks documented |

## Dependencies

`pnpm audit` before (both `pnpm audit` and `pnpm audit --prod` report the same set, because every vulnerable path is under a production dependency):

- 21 vulnerabilities: 1 critical, 10 high, 7 moderate, 3 low.
- Packages: `protobufjs` 8.0.0 (14 advisories), `@grpc/grpc-js` 1.12.6 (4), `ws` 8.21.0 (1), `zod` 3.22.4 (1), `elliptic` 6.6.1 (1).

After (`package.json` `pnpm.overrides`, minor bumps in the same major; `pnpm install --frozen-lockfile` works):

- 2 vulnerabilities: 1 high (`zod`, SA-04), 1 low (`elliptic`, SA-05). Neither has a non-breaking fix.

## Verified OK

- **Approval tokens** (`server/api/approval-tokens.ts`): 32 random bytes, stored as a SHA-256 digest. The compare uses `timingSafeEqual` against a dummy digest when no intent is held. Each token is bound to the intent's base id and exact fields, has a 10-minute TTL, and is consumed by a recorded approval. A rejection ends the intent for good. Both maps are capped at 500. Two concurrent approvals with the same token share one HCS submit (`server/hcs/service.ts` dedupes by event id), so the check-then-consume window cannot record two approvals.
- **Execute** (`server/execute/`): one-time execution is enforced by a synchronous `ledger.reserve` check-and-write. The approval must have been recorded by this process with identical fields, and denied or rejected intents are refused. M6 is re-evaluated server-side, with a $500 order cap and a $2,000 day cap. A ledger file that cannot be read fails closed.
- **Mainnet block:** the exchange URL is the testnet literal, and `assertTestnetSigningContext` checks URL, source and chain before signing (`server/hl/exchange.ts:7`, `:38`, `:208`).
- **Origin/CSRF:**
  - `/api/audit` and `/api/execute` require `Origin` host to equal `Host`, plus JSON content-type and a 4 KB body cap (declared and actual).
  - Explain, chat, news, quote, ENS, DeFi, Polymarket and tokens use the `MIDBOOK_EXPLAIN_ALLOWED_ORIGINS` allowlist (localhost only by default).
  - Same-origin GETs pass on `Sec-Fetch-Site: same-origin`, which a page on another site cannot forge.
- **Client IP:** `X-Forwarded-For` is ignored unless `MIDBOOK_TRUST_PROXY=1`, and then only the rightmost hop is used.
- **Rate-limit memory:** every per-IP window map is capped at 10,000 entries with an expired-first sweep. Chat and news caches are bounded.
- **Request bodies:** chat 32 KB, explain 16 KB, MCP 16 KB, audit/execute 4 KB. Reading stops at the cap. `readCapped` caps third-party responses for news (1 MB), Polymarket and CoinGecko.
- **SSRF:**
  - `/api/news/article` accepts https only, with no credentials or port, on a fixed host allowlist per outlet.
  - Redirects are followed by hand, at most 3, and only to the same outlet. Limits are 1 MB and 8 s.
  - Hosts are fixed public outlets, not user input, so no resolved-IP check is needed.
  - Quote, ENS and DeFi only call the configured RPC with validated addresses. Polymarket URLs are rebuilt from a regex-checked slug.
- **Static files:** decoded path, with `..`, backslash, NUL and dotfiles refused. The joined path must stay under the root, and `realpath` keeps symlinks inside `dist`. Only GET and HEAD are allowed. Unknown `/api` spellings get a JSON 404.
- **Errors and logs:** fixed error codes only. The prod server logs the error name only. No request bodies, headers or env values are logged.
- **Secrets:** no `VITE_` secret names, and no `server/` imports from `src/`. `.gitignore` covers `.env` and `.env.*` (keeping `.env.example`). Scripts print no keys.
- **Telegram:** a message or callback is accepted only when both chat id and sender id equal the owner, so group chats are refused and an invalid owner id accepts nothing. `parse_mode` is never set. The token appears only in the request URL.
- **Frontend:**
  - No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or markdown renderer. LLM, RSS and ENS text renders as React text.
  - All 16 `target="_blank"` links carry `rel="noopener noreferrer"`.
  - News, Polymarket and ENS URLs are checked for https and host on the client as well as the server.
