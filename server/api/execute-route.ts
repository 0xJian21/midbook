// POST /api/execute (and the guarded GET /api/execute-preview) for the Vite dev server and the production server: the explain origin allowlist
// and a strict per-IP rate limit (refused requests never read the body), then the same guards as POST
// /api/audit (same origin, JSON, at most 4 KB, fixed error codes), then one executeIntent call.
// Offline (Playwright) never executes; without a signer key it answers not_configured.
import type { IncomingMessage, ServerResponse } from "node:http"
import type { ExecuteReply } from "../../src/lib/execute.ts"
import { checkOrigin, clientIp, rateLimit, type RateWindows } from "../explain-guard.ts"
import { executeIntent, type ExecuteDeps } from "../execute/execute.ts"
import { findPerpMarket, marketableOrder, readPerpMarkets, type PerpMarkets } from "../hl/exchange.ts"
import { adaptNode, fail, guardedJson, sendReply, type AuditRequest, type Reply } from "./audit-route.ts"

const STATUS: Partial<Record<string, number>> = {
  invalid_request: 400,
  not_configured: 503,
  frozen: 423,
  signer_unavailable: 503,
  ledger_unavailable: 503,
  market_unavailable: 503,
  internal_error: 500,
}

type Env = Record<string, string | undefined>
export type ExecuteOptions = { offline?: boolean; configured: () => boolean }
export type ExecuteGuardOptions = ExecuteOptions & { env: Env; now?: () => number }

const DEFAULT_EXECUTE_LIMIT = 5
const DEFAULT_PREVIEW_LIMIT = 30
const executeWindows: RateWindows = new Map()
const previewWindows: RateWindows = new Map()

export const resetExecuteGuardForTests = () => {
  executeWindows.clear()
  previewWindows.clear()
  markets = null
}

// Allowlist: MIDBOOK_EXPLAIN_ALLOWED_ORIGINS. Limit: MIDBOOK_EXECUTE_RATE_LIMIT (default 5) per
// MIDBOOK_EXECUTE_RATE_WINDOW_MS (default 60 s), its own counter; keying follows MIDBOOK_TRUST_PROXY.
// The preview has its own counter (MIDBOOK_EXECUTE_PREVIEW_RATE_LIMIT, default 30, and
// MIDBOOK_EXECUTE_PREVIEW_RATE_WINDOW_MS). Browsers send no Origin on a same-origin GET, so the
// preview also accepts `Sec-Fetch-Site: same-origin`, which a page on another site cannot forge.
// Also guards the read-only GET /api/quote and /api/ens (server/api/eth-read-route.ts).
export function guard(
  req: IncomingMessage,
  { env, now = Date.now }: { env: Env; now?: () => number },
  { windows, prefix, defaultLimit, sameOriginGet }: { windows: RateWindows; prefix: string; defaultLimit: number; sameOriginGet: boolean },
): Reply | null {
  const header = (name: string) => {
    const v = req.headers[name]
    return Array.isArray(v) ? v[0] : v
  }
  const sameOrigin = sameOriginGet && header("sec-fetch-site") === "same-origin"
  const refused =
    (sameOrigin ? null : checkOrigin({ origin: header("origin"), referer: header("referer"), env })) ??
    rateLimit(
      windows,
      clientIp(env, header("x-forwarded-for"), req.socket.remoteAddress),
      { MIDBOOK_EXPLAIN_RATE_LIMIT: env[`${prefix}_RATE_LIMIT`], MIDBOOK_EXPLAIN_RATE_WINDOW_MS: env[`${prefix}_RATE_WINDOW_MS`] },
      now(),
      defaultLimit,
    )
  if (!refused) return null
  const error = refused.status === 429 ? "rate_limited" : "forbidden"
  return { status: refused.status, json: { ok: false, error }, headers: refused.headers, close: true }
}

// Transport-free request logic, so it is testable without a server.
export async function handleExecute(
  req: AuditRequest,
  run: (body: unknown) => Promise<ExecuteReply>,
  { offline = false, configured }: ExecuteOptions,
): Promise<Reply> {
  if (req.method !== "POST") return fail(405, "method_not_allowed")
  const g = await guardedJson(req, offline, "invalid_request")
  if ("reply" in g) return g.reply
  if (!configured()) return fail(503, "not_configured")
  const r = await run(g.json)
  // Refusals before signing are 4xx/5xx; an order that reached the exchange is always 200.
  return { status: r.ok ? 200 : (STATUS[r.error] ?? 409), json: r }
}

// `deps.audit` must be the AuditService that /api/audit posts through, so the approval this checks
// is one this process recorded.
export async function handleExecuteHttp(deps: ExecuteDeps, req: IncomingMessage, res: ServerResponse, opts: ExecuteGuardOptions) {
  const refused = guard(req, opts, { windows: executeWindows, prefix: "MIDBOOK_EXECUTE", defaultLimit: DEFAULT_EXECUTE_LIMIT, sameOriginGet: false })
  if (refused) return sendReply(req, res, refused)
  sendReply(req, res, await adaptNode(req, (r) => handleExecute(r, (body) => executeIntent(body, deps), opts)))
}

// Short-lived market cache for the preview only (/api/execute always reads a fresh price). `meta` and
// `allMids` cover every coin, so one entry serves any market and an unknown coin costs no extra read.
// Holding the promise dedupes concurrent requests; a failed read is dropped so the next request retries.
const MARKET_TTL_MS = 5000
let markets: { at: number; read: Promise<PerpMarkets> } | null = null

function cachedMarkets(doFetch: typeof globalThis.fetch, now: number): Promise<PerpMarkets> {
  if (markets && now - markets.at < MARKET_TTL_MS) return markets.read
  const read = readPerpMarkets(doFetch)
  markets = { at: now, read }
  read.catch(() => {
    if (markets?.read === read) markets = null
  })
  return read
}

export type PreviewReply = { ok: true; mid: number; size: number }

// GET /api/execute-preview?market=SOL&side=sell&notional=15: the size /api/execute would order right
// now, from the same testnet mid and the same sizing rule. Read-only: no key, no signature, no order.
export async function handleExecutePreview(
  req: AuditRequest & { url?: string },
  { fetch: doFetch, offline = false, now = Date.now }: { fetch: typeof globalThis.fetch; offline?: boolean; now?: () => number },
): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  if (offline) return fail(503, "not_configured")
  const q = new URL(req.url ?? "", "http://x").searchParams
  const market = q.get("market") ?? ""
  const side = q.get("side")
  const notional = Number(q.get("notional"))
  if (!/^[A-Za-z0-9]{1,12}$/.test(market) || (side !== "sell" && side !== "buy") || !(notional > 0) || !Number.isFinite(notional)) {
    return fail(400, "invalid_request")
  }
  try {
    const m = findPerpMarket(market, await cachedMarkets(doFetch, now()))
    const { size } = marketableOrder(m.mid, side === "buy", notional, m.szDecimals)
    return { status: 200, json: { ok: true, mid: m.mid, size } satisfies PreviewReply }
  } catch {
    return fail(503, "market_unavailable")
  }
}

export async function handleExecutePreviewHttp(
  req: IncomingMessage,
  res: ServerResponse,
  opts: { fetch: typeof globalThis.fetch; offline?: boolean; env: Env; now?: () => number },
) {
  const refused = guard(req, opts, { windows: previewWindows, prefix: "MIDBOOK_EXECUTE_PREVIEW", defaultLimit: DEFAULT_PREVIEW_LIMIT, sameOriginGet: true })
  if (refused) return sendReply(req, res, refused)
  sendReply(req, res, await adaptNode(req, (r) => handleExecutePreview({ ...r, url: req.url }, opts)))
}
