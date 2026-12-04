// Read-only Uniswap v3 spot price check. One QuoterV2 eth_call over a keyless public Ethereum RPC.
// No signing, no approvals, no swap. Pure of I/O except the injected fetch.

export const QUOTER_V2 = "0x61fFE014bA17989E743c5F6cB21bF9697530B21e"
export const DEFAULT_ETH_RPC_URL = "https://ethereum-rpc.publicnode.com"
// quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96))
const SELECTOR = "c6a5026a"

const USDC = { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 }

type Pool = { tokenIn: { address: string; decimals: number }; tokenOut: typeof USDC; fee: number; pair: string }

// Only underlyings with a known Ethereum mainnet pool. Everything else is "no_pool".
export const POOLS: Record<string, Pool> = {
  ETH: {
    tokenIn: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
    tokenOut: USDC,
    fee: 500,
    pair: "WETH/USDC 0.05%",
  },
}

export type Quote = {
  underlying: string
  amountIn: string
  amountOutUsdc: string
  usdcPerUnit: number
  source: "Uniswap v3 QuoterV2"
  chain: "Ethereum"
  pool: string
  quotedAt: string
}

export type QuoteError = "no_pool" | "invalid_amount" | "rpc_failed" | "bad_response"
export type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: QuoteError }

const pad = (hex: string) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0")

// Decimal string to integer base units, exactly. Null when malformed, zero, or too precise.
export function toUnits(amount: string, decimals: number): bigint | null {
  const m = /^(\d{1,12})(?:\.(\d{1,18}))?$/.exec(amount)
  if (!m || (m[2]?.length ?? 0) > decimals) return null
  const units = BigInt(m[1] + (m[2] ?? "").padEnd(decimals, "0"))
  return units > 0n ? units : null
}

export function fromUnits(units: bigint, decimals: number): string {
  const s = units.toString().padStart(decimals + 1, "0")
  const whole = s.slice(0, -decimals)
  const frac = s.slice(-decimals).replace(/0+$/, "")
  return frac ? `${whole}.${frac}` : whole
}

export function encodeQuoteCall(pool: Pool, amountIn: bigint): string {
  return (
    "0x" + SELECTOR + pad(pool.tokenIn.address) + pad(pool.tokenOut.address) + pad(amountIn.toString(16)) + pad(pool.fee.toString(16)) + pad("0")
  )
}

// The first return word of quoteExactInputSingle is amountOut.
export function decodeAmountOut(result: unknown): bigint | null {
  if (typeof result !== "string" || !/^0x[0-9a-fA-F]{64,}$/.test(result)) return null
  const out = BigInt("0x" + result.slice(2, 66))
  return out > 0n ? out : null
}

export async function getQuote(
  underlying: string,
  amount: string,
  { fetch: doFetch, rpcUrl = DEFAULT_ETH_RPC_URL, now = () => new Date() }: { fetch: typeof fetch; rpcUrl?: string; now?: () => Date },
): Promise<QuoteResult> {
  const pool = Object.hasOwn(POOLS, underlying) ? POOLS[underlying] : undefined
  if (!pool) return { ok: false, error: "no_pool" }
  const amountIn = toUnits(amount, pool.tokenIn.decimals)
  if (amountIn === null) return { ok: false, error: "invalid_amount" }

  let json: { result?: unknown; error?: unknown }
  try {
    const res = await doFetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [{ to: QUOTER_V2, data: encodeQuoteCall(pool, amountIn) }, "latest"],
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { ok: false, error: "rpc_failed" }
    json = (await res.json()) as typeof json
  } catch {
    return { ok: false, error: "rpc_failed" }
  }
  if (json.error !== undefined) return { ok: false, error: "rpc_failed" }
  const out = decodeAmountOut(json.result)
  if (out === null) return { ok: false, error: "bad_response" }

  const amountOutUsdc = fromUnits(out, pool.tokenOut.decimals)
  return {
    ok: true,
    quote: {
      underlying,
      amountIn: fromUnits(amountIn, pool.tokenIn.decimals),
      amountOutUsdc,
      usdcPerUnit: Number(amountOutUsdc) / Number(fromUnits(amountIn, pool.tokenIn.decimals)),
      source: "Uniswap v3 QuoterV2",
      chain: "Ethereum",
      pool: pool.pair,
      quotedAt: now().toISOString(),
    },
  }
}
