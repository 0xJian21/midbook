// Hyperliquid TESTNET order and cancel: build, sign (L1 phantom agent) and post. Server-side only.
// Only `order` and `cancel` can be built, signed or posted. There is no generic action signer, and
// the exchange host is a pinned testnet literal: no env, no parameter, no mainnet.
import { concat, keccak256, type Hex } from "viem"

export const HL_TESTNET_API = "https://api.hyperliquid-testnet.xyz"
const EXCHANGE_URL = `${HL_TESTNET_API}/exchange`
const INFO_URL = `${HL_TESTNET_API}/info`

// The phantom-agent source: "a" signs for mainnet, "b" for testnet.
const SOURCE = "b"

export const L1_DOMAIN = {
  name: "Exchange",
  version: "1",
  chainId: 1337,
  verifyingContract: "0x0000000000000000000000000000000000000000",
} as const

const AGENT_TYPES = {
  Agent: [
    { name: "source", type: "string" },
    { name: "connectionId", type: "bytes32" },
  ],
} as const

// Every failure carries a fixed code only: never a key, a signature, an address or upstream text.
export class HlError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = "HlError"
    this.code = code
  }
}

// Runs right before every signature and every POST to /exchange.
export function assertTestnetSigningContext(ctx: {
  url: string
  source: string
  domain: { name?: string; chainId?: number }
}): void {
  if (ctx.url !== "https://api.hyperliquid-testnet.xyz/exchange") throw new HlError("mainnet_blocked")
  if (ctx.source !== "b") throw new HlError("mainnet_blocked")
  if (ctx.domain.name !== "Exchange" || ctx.domain.chainId !== 1337) throw new HlError("mainnet_blocked")
}

// Wire shapes. Key order is the msgpack order, so it is part of the signature.
export type OrderAction = {
  type: "order"
  orders: [{ a: number; b: boolean; p: string; s: string; r: boolean; t: { limit: { tif: "Ioc" } } }]
  grouping: "na"
}
export type CancelAction = { type: "cancel"; cancels: [{ a: number; o: number }] }
export type L1Action = OrderAction | CancelAction

const DECIMAL_RE = /^(0|[1-9]\d*)(\.\d*[1-9])?$/
const isIndex = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0
const keysAre = (o: object, keys: string[]) => Object.keys(o).join() === keys.join()

// Perps only: asset index 0..9999 (spot is 10000+, HIP-3 100000+).
const isPerpIndex = (a: unknown) => isIndex(a) && a < 10000

// The runtime allowlist. Exactly one IOC order with no builder, cloid or vault, or exactly one cancel.
// Anything else (transfers, withdraw, usdSend, spotSend, vault actions, approveAgent, ...) is refused.
export function assertAllowedAction(action: unknown): asserts action is L1Action {
  const a = action as Record<string, unknown> | null
  if (typeof a !== "object" || a === null) throw new HlError("action_not_allowed")
  if (a.type === "order" && keysAre(a, ["type", "orders", "grouping"]) && a.grouping === "na") {
    const orders = a.orders
    if (Array.isArray(orders) && orders.length === 1) {
      const o = orders[0] as Record<string, unknown>
      const t = o?.t as { limit?: { tif?: unknown } } | undefined
      if (
        keysAre(o, ["a", "b", "p", "s", "r", "t"]) &&
        isPerpIndex(o.a) &&
        typeof o.b === "boolean" &&
        typeof o.r === "boolean" &&
        typeof o.p === "string" &&
        DECIMAL_RE.test(o.p) &&
        typeof o.s === "string" &&
        DECIMAL_RE.test(o.s) &&
        Number(o.s) > 0 &&
        typeof t === "object" &&
        keysAre(t, ["limit"]) &&
        keysAre(t.limit ?? {}, ["tif"]) &&
        t.limit?.tif === "Ioc"
      ) {
        return
      }
    }
  }
  if (a.type === "cancel" && keysAre(a, ["type", "cancels"]) && Array.isArray(a.cancels) && a.cancels.length === 1) {
    const c = a.cancels[0] as Record<string, unknown>
    if (keysAre(c, ["a", "o"]) && isPerpIndex(c.a) && isIndex(c.o)) return
  }
  throw new HlError("action_not_allowed")
}

// Canonical decimal string: at most 8 decimals, no trailing zeros, never an exponent.
export function toWire(x: number): string {
  if (!Number.isFinite(x) || x < 0) throw new HlError("invalid_number")
  const s = x.toFixed(8).replace(/0+$/, "").replace(/\.$/, "")
  return s === "-0" ? "0" : s
}

export function buildOrder(o: { asset: number; isBuy: boolean; price: number; size: number; reduceOnly: boolean }): OrderAction {
  const action: OrderAction = {
    type: "order",
    orders: [{ a: o.asset, b: o.isBuy, p: toWire(o.price), s: toWire(o.size), r: o.reduceOnly, t: { limit: { tif: "Ioc" } } }],
    grouping: "na",
  }
  assertAllowedAction(action)
  return action
}

export function buildCancel(asset: number, oid: number): CancelAction {
  const action: CancelAction = { type: "cancel", cancels: [{ a: asset, o: oid }] }
  assertAllowedAction(action)
  return action
}

// HL price rules for perps: 5 significant figures and at most (6 - szDecimals) decimals.
export function roundPrice(px: number, szDecimals: number): number {
  return Number(Number(px.toPrecision(5)).toFixed(Math.max(0, 6 - szDecimals)))
}

// The highest price an IOC can fill at: a buy's limit; for a sell, the best bid, which is at most the
// mid (a sell fills at its limit or HIGHER, so its limit is no bound).
export const worstFillPrice = (mid: number, limit: number, isBuy: boolean) => (isBuy ? limit : mid)

// size x price in USD, without float noise: rounded to 6 decimals, the most an HL size x limit can have.
export const notionalUsd = (size: number, price: number) => Number((size * price).toFixed(6))

// Marketable IOC limit: mid +/- 1%, then size = notional / worst fill price rounded DOWN to szDecimals.
export const SLIPPAGE = 0.01
export function marketableOrder(mid: number, isBuy: boolean, notional: number, szDecimals: number) {
  const price = roundPrice(mid * (isBuy ? 1 + SLIPPAGE : 1 - SLIPPAGE), szDecimals)
  const worst = worstFillPrice(mid, price, isBuy)
  const scale = 10 ** szDecimals
  const size = Math.floor((notional / worst) * scale) / scale
  return { price, size, worstCaseUsd: notionalUsd(size, worst) }
}

// Minimal msgpack for the action shapes above: maps, arrays, short strings, booleans, uints.
function pack(v: unknown, out: number[]): void {
  if (typeof v === "boolean") {
    out.push(v ? 0xc3 : 0xc2)
  } else if (typeof v === "number") {
    if (!Number.isSafeInteger(v) || v < 0) throw new HlError("unencodable")
    if (v < 0x80) out.push(v)
    else if (v <= 0xff) out.push(0xcc, v)
    else if (v <= 0xffff) out.push(0xcd, v >> 8, v & 0xff)
    else if (v <= 0xffffffff) out.push(0xce, ...be(BigInt(v), 4))
    else out.push(0xcf, ...be(BigInt(v), 8))
  } else if (typeof v === "string") {
    const bytes = new TextEncoder().encode(v)
    if (bytes.length < 32) out.push(0xa0 | bytes.length)
    else if (bytes.length <= 0xff) out.push(0xd9, bytes.length)
    else throw new HlError("unencodable")
    out.push(...bytes)
  } else if (Array.isArray(v)) {
    if (v.length > 15) throw new HlError("unencodable")
    out.push(0x90 | v.length)
    for (const x of v) pack(x, out)
  } else if (typeof v === "object" && v !== null) {
    const entries = Object.entries(v)
    if (entries.length > 15) throw new HlError("unencodable")
    out.push(0x80 | entries.length)
    for (const [k, x] of entries) {
      pack(k, out)
      pack(x, out)
    }
  } else {
    throw new HlError("unencodable")
  }
}

function be(n: bigint, bytes: number): number[] {
  return Array.from({ length: bytes }, (_, i) => Number((n >> BigInt(8 * (bytes - 1 - i))) & 0xffn))
}

export function msgpack(v: unknown): Uint8Array {
  const out: number[] = []
  pack(v, out)
  return Uint8Array.from(out)
}

// keccak256(msgpack(action) || nonce as uint64 BE || 0x00 for "no vault"). No vault, no expiresAfter.
export function connectionId(action: L1Action, nonce: number): Hex {
  return keccak256(concat([msgpack(action), Uint8Array.from(be(BigInt(nonce), 8)), Uint8Array.from([0])]))
}

// The demo signer, or later option C's one-time key. Only ever asked to sign the L1 Agent message.
export type TypedDataSigner = {
  signTypedData(td: {
    domain: typeof L1_DOMAIN
    types: typeof AGENT_TYPES
    primaryType: "Agent"
    message: { source: string; connectionId: Hex }
  }): Promise<Hex>
}

export type SignedRequest = { action: L1Action; nonce: number; signature: { r: Hex; s: Hex; v: number } }

export async function signL1(signer: TypedDataSigner, action: L1Action, nonce: number): Promise<SignedRequest> {
  assertAllowedAction(action)
  assertTestnetSigningContext({ url: EXCHANGE_URL, source: SOURCE, domain: L1_DOMAIN })
  let sig: Hex
  try {
    sig = await signer.signTypedData({
      domain: L1_DOMAIN,
      types: AGENT_TYPES,
      primaryType: "Agent",
      message: { source: SOURCE, connectionId: connectionId(action, nonce) },
    })
  } catch (e) {
    // Never pass the signer's own error on: it could quote what it was given.
    throw e instanceof HlError ? e : new HlError("sign_failed")
  }
  const v = parseInt(sig.slice(130, 132), 16)
  return { action, nonce, signature: { r: `0x${sig.slice(2, 66)}`, s: `0x${sig.slice(66, 130)}`, v: v < 27 ? v + 27 : v } }
}

export async function postExchange(req: SignedRequest, fetchImpl: typeof fetch): Promise<unknown> {
  assertAllowedAction(req.action)
  assertTestnetSigningContext({ url: EXCHANGE_URL, source: SOURCE, domain: L1_DOMAIN })
  return postJson(EXCHANGE_URL, { action: req.action, nonce: req.nonce, signature: req.signature }, fetchImpl, "exchange_unreachable")
}

// Every HL call gives up after this long, so a hung host never hangs a request.
export const FETCH_TIMEOUT_MS = 10_000

// One JSON POST, reply body included, within FETCH_TIMEOUT_MS. Any failure is the fixed code.
async function postJson(url: string, body: unknown, fetchImpl: typeof fetch, code: string): Promise<unknown> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: abort.signal,
    })
    if (!res.ok) throw new Error()
    return await res.json()
  } catch {
    throw new HlError(code)
  } finally {
    clearTimeout(timer)
  }
}

// Read-only testnet info: the perp meta (asset index, szDecimals) and the mid for one coin.
export async function perpMarket(coin: string, fetchImpl: typeof fetch): Promise<PerpMarket> {
  return findPerpMarket(coin, await readPerpMarkets(fetchImpl))
}

export type PerpMarkets = { meta: unknown; mids: unknown }
export type PerpMarket = { asset: number; szDecimals: number; mid: number }

// The two coin-independent reads behind perpMarket, so a caller can cache them once for every coin.
export async function readPerpMarkets(fetchImpl: typeof fetch): Promise<PerpMarkets> {
  const [meta, mids] = await Promise.all([info({ type: "meta" }, fetchImpl), info({ type: "allMids" }, fetchImpl)])
  return { meta, mids }
}

export function findPerpMarket(coin: string, { meta, mids }: PerpMarkets): PerpMarket {
  const universe = (meta as { universe?: unknown })?.universe
  if (!Array.isArray(universe)) throw new HlError("market_unavailable")
  const asset = universe.findIndex((u) => (u as { name?: unknown })?.name === coin)
  const entry = universe[asset] as { szDecimals?: unknown; isDelisted?: unknown } | undefined
  const szDecimals = entry?.szDecimals
  const mid = Number((mids as Record<string, unknown> | null)?.[coin])
  if (!entry || entry.isDelisted === true || !isIndex(szDecimals) || szDecimals > 6 || !(mid > 0)) {
    throw new HlError("market_unavailable")
  }
  return { asset, szDecimals, mid }
}

export async function info(body: Record<string, unknown>, fetchImpl: typeof fetch): Promise<unknown> {
  return postJson(INFO_URL, body, fetchImpl, "market_unavailable")
}

export type OrderOutcome =
  | { status: "filled"; orderId: number; filledSize: string; avgPrice: string }
  | { status: "resting"; orderId: number }
  | { status: "error"; error: "no_match" | "insufficient_margin" | "exchange_rejected" }

// Reads the /exchange reply for one order. HL error text can name addresses, so only a fixed code
// comes out.
export function readOrderOutcome(reply: unknown): OrderOutcome {
  const r = reply as { status?: unknown; response?: { data?: { statuses?: unknown } } } | null
  const st = Array.isArray(r?.response?.data?.statuses) ? (r.response.data.statuses[0] as Record<string, unknown>) : undefined
  if (r?.status === "ok" && st) {
    const filled = st.filled as { oid?: unknown; totalSz?: unknown; avgPx?: unknown } | undefined
    if (filled && isIndex(filled.oid) && typeof filled.totalSz === "string" && DECIMAL_NUM.test(filled.totalSz) && typeof filled.avgPx === "string" && DECIMAL_NUM.test(filled.avgPx)) {
      return { status: "filled", orderId: filled.oid, filledSize: filled.totalSz, avgPrice: filled.avgPx }
    }
    const resting = st.resting as { oid?: unknown } | undefined
    if (resting && isIndex(resting.oid)) return { status: "resting", orderId: resting.oid }
  }
  const text = typeof st?.error === "string" ? st.error : typeof r?.response === "string" ? r.response : ""
  if (/could not immediately match/i.test(text)) return { status: "error", error: "no_match" }
  if (/margin/i.test(text)) return { status: "error", error: "insufficient_margin" }
  return { status: "error", error: "exchange_rejected" }
}

const DECIMAL_NUM = /^\d{1,20}(\.\d{1,20})?$/
