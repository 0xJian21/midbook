// GET /api/quote (M9) and GET /api/ens (M10) for the Vite dev server and the production server. Read-only:
// each is one or a few keyless eth_calls to MIDBOOK_ETH_RPC_URL (or the public default). No key, no signing, no swap.
// Guards, before any RPC call: the explain origin allowlist (a same-origin browser GET passes via
// `Sec-Fetch-Site: same-origin`) and a per-IP limit with its own counter per route. Fixed error codes only.
import type { IncomingMessage, ServerResponse } from "node:http"
import type { RateWindows } from "../explain-guard.ts"
import { agentIdentity, resolveAddress, resolveIdentity, type Identity } from "../ens/ens.ts"
import { DEFAULT_ETH_RPC_URL } from "../eth.ts"
import { getQuote, type QuoteError, type QuoteResult } from "../quote/quote.ts"
import { readAaveRates, readLpPositions, type AaveRates, type LpPosition } from "../defi/defi.ts"
import { inflight } from "../inflight.ts"
import { fail, sendReply, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>
export type EthReadOptions = { env: Env; fetch: typeof globalThis.fetch; offline?: boolean; now?: () => number }

const QUOTE_STATUS: Record<QuoteError, number> = { no_pool: 404, invalid_amount: 400, rpc_failed: 502, bad_response: 502 }
const ADDRESS = /^0x[0-9a-fA-F]{40}$/

// Limits: MIDBOOK_QUOTE_RATE_LIMIT (default 30) per MIDBOOK_QUOTE_RATE_WINDOW_MS, and MIDBOOK_ENS_RATE_LIMIT
// (default 60, one request per watchlist row) per MIDBOOK_ENS_RATE_WINDOW_MS. Windows default to 60 s.
const quoteWindows: RateWindows = new Map()
const ensWindows: RateWindows = new Map()

// Successful answers only, so a failed RPC read is retried on the next request. Keys are validated input.
const QUOTE_TTL_MS = 15_000
const ENS_TTL_MS = 5 * 60_000
const MAX_CACHED = 1000
const quoteCache = new Map<string, { at: number; reply: QuoteResult }>()
// v4 Track 5: LP positions per owner and the Aave rates. MIDBOOK_DEFI_RATE_LIMIT (default 20) per window.
const defiWindows: RateWindows = new Map()
const DEFI_TTL_MS = 60_000
const lpCache = new Map<string, { at: number; positions: LpPosition[] }>()
const aaveCache = new Map<string, { at: number; rates: AaveRates }>()
const ensCache = new Map<string, { at: number; identity: Identity | null }>()
// Reads in flight, so a burst of identical requests after a cache miss makes one RPC read.
const pendingQuotes = new Map<string, ReturnType<typeof getQuote>>()
const pendingEns = new Map<string, ReturnType<typeof resolveIdentity>>()
const pendingAave = new Map<string, ReturnType<typeof readAaveRates>>()
const pendingLp = new Map<string, ReturnType<typeof readLpPositions>>()

function cached<T extends { at: number }>(cache: Map<string, T>, key: string, ttl: number, now: number): T | undefined {
  const hit = cache.get(key)
  return hit && now - hit.at < ttl ? hit : undefined
}
function store<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= MAX_CACHED) cache.clear()
  cache.set(key, value)
}

export const resetEthReadForTests = () => {
  for (const m of [quoteWindows, ensWindows, quoteCache, ensCache, defiWindows, lpCache, aaveCache]) m.clear()
}

const rpcUrl = (env: Env) => env.MIDBOOK_ETH_RPC_URL || DEFAULT_ETH_RPC_URL
const query = (url: string | undefined) => new URL(url ?? "", "http://x").searchParams

// GET /api/quote?underlying=ETH&amount=3. Offline (Playwright) never reaches the network.
export async function handleQuote(req: { method?: string; url?: string }, { env, fetch: doFetch, offline = false, now = Date.now }: EthReadOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  if (offline) return fail(502, "rpc_failed")
  const q = query(req.url)
  const underlying = q.get("underlying") ?? ""
  const amount = q.get("amount") ?? ""
  const key = `${underlying}|${amount}`
  const hit = cached(quoteCache, key, QUOTE_TTL_MS, now())
  if (hit) return { status: 200, json: hit.reply }
  const r = await inflight(pendingQuotes, key, () => getQuote(underlying, amount, { fetch: doFetch, rpcUrl: rpcUrl(env) }))
  if (!r.ok) return { status: QUOTE_STATUS[r.error], json: r }
  store(quoteCache, key, { at: now(), reply: r })
  return { status: 200, json: r }
}

// GET /api/ens?address=0x…, ?name=x.eth or ?agent=1. Replies {ok:true,name,avatar} (name null when there is none).
export async function handleEns(req: { method?: string; url?: string }, { env, fetch: doFetch, offline = false, now = Date.now }: EthReadOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  if (offline) return fail(502, "rpc_failed")
  const q = query(req.url)
  const reply = (identity: Identity | null): Reply => ({ status: 200, json: { ok: true, name: identity?.name ?? null, avatar: identity?.avatar ?? null } })
  // The agent's own name: one call per page load, and a failure shows the "Midbook" label, so it is not cached.
  if (q.get("agent") === "1") {
    const a = (await agentIdentity(env, { fetch: doFetch })).ens
    return a ? { status: 200, json: { ok: true, name: a.name, avatar: a.avatar, network: a.network, records: a.records, address: a.address } } : reply(null)
  }
  // GET /api/ens?name=x.eth: the address the name points to ({ok:true,name,address}, address null when none).
  const name = q.get("name")
  if (name !== null) {
    const n = name.trim().toLowerCase()
    const r = await resolveAddress(n, { fetch: doFetch, rpcUrl: rpcUrl(env) })
    if (!r.ok) return fail(502, "rpc_failed")
    return { status: 200, json: { ok: true, name: n, address: r.address } }
  }
  const address = q.get("address") ?? ""
  if (!ADDRESS.test(address)) return fail(400, "invalid_address")
  const key = address.toLowerCase()
  const hit = cached(ensCache, key, ENS_TTL_MS, now())
  if (hit) return reply(hit.identity)
  const r = await inflight(pendingEns, key, () => resolveIdentity(address, { fetch: doFetch, rpcUrl: rpcUrl(env) }))
  if (!r.ok) return fail(502, "rpc_failed")
  store(ensCache, key, { at: now(), identity: r.identity })
  return reply(r.identity)
}

export async function handleQuoteHttp(req: IncomingMessage, res: ServerResponse, opts: EthReadOptions) {
  const refused = guard(req, opts, { windows: quoteWindows, prefix: "MIDBOOK_QUOTE", defaultLimit: 30, sameOriginGet: true })
  sendReply(req, res, refused ?? (await handleQuote(req, opts)))
}

export async function handleEnsHttp(req: IncomingMessage, res: ServerResponse, opts: EthReadOptions) {
  const refused = guard(req, opts, { windows: ensWindows, prefix: "MIDBOOK_ENS", defaultLimit: 60, sameOriginGet: true })
  sendReply(req, res, refused ?? (await handleEns(req, opts)))
}

// GET /api/defi/lp?address=0x…: the owner's live Uniswap v3 positions (at most 12, newest first).
// GET /api/defi/aave: Aave v3 WETH supply rate, WETH LTV and liquidation threshold, USDC borrow rate.
export async function handleDefi(req: { method?: string; url?: string }, { env, fetch: doFetch, offline = false, now = Date.now }: EthReadOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  if (offline) return fail(502, "rpc_failed")
  const path = new URL(req.url ?? "", "http://x").pathname
  const rpc = { fetch: doFetch, rpcUrl: rpcUrl(env) }
  if (path.endsWith("/aave")) {
    const hit = cached(aaveCache, "aave", DEFI_TTL_MS, now())
    if (hit) return { status: 200, json: { ok: true, rates: hit.rates } }
    const r = await inflight(pendingAave, "aave", () => readAaveRates(rpc))
    if (!r.ok) return fail(502, r.error)
    store(aaveCache, "aave", { at: now(), rates: r.rates })
    return { status: 200, json: r }
  }
  if (!path.endsWith("/lp")) return fail(404, "not_found")
  const address = query(req.url).get("address") ?? ""
  if (!ADDRESS.test(address)) return fail(400, "invalid_address")
  const key = address.toLowerCase()
  const hit = cached(lpCache, key, DEFI_TTL_MS, now())
  if (hit) return { status: 200, json: { ok: true, positions: hit.positions } }
  const r = await inflight(pendingLp, key, () => readLpPositions(address, rpc))
  if (!r.ok) return fail(502, r.error)
  store(lpCache, key, { at: now(), positions: r.positions })
  return { status: 200, json: r }
}

export async function handleDefiHttp(req: IncomingMessage, res: ServerResponse, opts: EthReadOptions) {
  const refused = guard(req, opts, { windows: defiWindows, prefix: "MIDBOOK_DEFI", defaultLimit: 20, sameOriginGet: true })
  sendReply(req, res, refused ?? (await handleDefi(req, opts)))
}
