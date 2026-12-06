// Uniswap v3 LP positions for the LP and margin page (v4 Track 5): read through GET /api/defi/lp, then oriented to
// "a volatile token priced in a stablecoin" so the page can show the range in dollars, the LP's delta and IL vs HODL.
export type Token = { address: string; symbol: string; decimals: number }
export type LpPosition = {
  tokenId: string
  token0: Token
  token1: Token
  fee: number
  tickLower: number
  tickUpper: number
  tick: number
  price: number
  priceLower: number
  priceUpper: number
  liquidity: string
  amount0: number
  amount1: number
  fees0: number
  fees1: number
}

export class LpError extends Error {}

const isPosition = (p: unknown): p is LpPosition => {
  const x = p as LpPosition
  const tok = (t: Token) => typeof t?.symbol === "string" && Number.isInteger(t.decimals)
  return (
    typeof x?.tokenId === "string" &&
    tok(x.token0) &&
    tok(x.token1) &&
    [x.fee, x.tickLower, x.tickUpper, x.tick, x.price, x.priceLower, x.priceUpper, x.amount0, x.amount1, x.fees0, x.fees1].every((n) => typeof n === "number" && Number.isFinite(n)) &&
    typeof x.liquidity === "string"
  )
}

export async function fetchLpPositions(address: string, signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<LpPosition[]> {
  const res = await doFetch(`/api/defi/lp?address=${encodeURIComponent(address)}`, { signal })
  const body = (await res.json().catch(() => null)) as { ok?: boolean; positions?: unknown } | null
  if (!res.ok || !body?.ok || !Array.isArray(body.positions)) throw new LpError(res.status === 429 ? "Too many reads, try again in a minute" : "Could not read Uniswap positions")
  return body.positions.filter(isPosition)
}

const STABLES = new Set(["USDC", "USDT", "DAI", "USDS", "USDE", "PYUSD", "FRAX", "LUSD", "GHO", "USDC.E"])
// The Hyperliquid perp that hedges a token, by symbol.
const PERP: Record<string, string> = { WETH: "ETH", ETH: "ETH", STETH: "ETH", WSTETH: "ETH", WBTC: "BTC", CBBTC: "BTC", TBTC: "BTC" }
export const perpFor = (symbol: string) => PERP[symbol.toUpperCase()] ?? symbol.toUpperCase()

// A position seen as volatile vs stable: prices in stable per volatile. null when neither or both legs are stable.
export type Oriented = {
  volatile: string
  stable: string
  price: number
  lower: number
  upper: number
  inRange: boolean
  volatileAmount: number
  stableAmount: number
  feesUsd: number
  valueUsd: number
  // Volatile units the LP is long right now (its delta).
  delta: number
  // At a different price (stable per volatile): the volatile and stable amounts the same liquidity would hold.
  amountsAt: (price: number) => { volatileAmount: number; stableAmount: number }
}

export function orient(p: LpPosition): Oriented | null {
  const s0 = STABLES.has(p.token0.symbol.toUpperCase())
  const s1 = STABLES.has(p.token1.symbol.toUpperCase())
  if (s0 === s1) return null
  // price is token1 per token0. Volatile token0 (stable token1): price as is; otherwise its inverse.
  const flip = s0
  const toUsd = (x: number) => (flip ? 1 / x : x)
  const price = toUsd(p.price)
  const a = toUsd(p.priceLower)
  const b = toUsd(p.priceUpper)
  const [lower, upper] = a < b ? [a, b] : [b, a]
  const volatileAmount = flip ? p.amount1 : p.amount0
  const stableAmount = flip ? p.amount0 : p.amount1
  const volFees = flip ? p.fees1 : p.fees0
  const stableFees = flip ? p.fees0 : p.fees1
  const L = Number(p.liquidity)
  const d0 = p.token0.decimals
  const d1 = p.token1.decimals
  const sa = Math.sqrt(1.0001 ** p.tickLower)
  const sb = Math.sqrt(1.0001 ** p.tickUpper)
  const amountsAt = (usd: number) => {
    // Back to the raw token1-per-token0 price the pool math uses.
    const raw = (flip ? 1 / usd : usd) / 10 ** (d0 - d1)
    const sp = Math.sqrt(raw)
    const [r0, r1] = sp <= sa ? [(L * (sb - sa)) / (sa * sb), 0] : sp >= sb ? [0, L * (sb - sa)] : [(L * (sb - sp)) / (sp * sb), L * (sp - sa)]
    const a0 = r0 / 10 ** d0
    const a1 = r1 / 10 ** d1
    return flip ? { volatileAmount: a1, stableAmount: a0 } : { volatileAmount: a0, stableAmount: a1 }
  }
  return {
    volatile: (flip ? p.token1 : p.token0).symbol,
    stable: (flip ? p.token0 : p.token1).symbol,
    price,
    lower,
    upper,
    inRange: price >= lower && price <= upper,
    volatileAmount,
    stableAmount,
    feesUsd: volFees * price + stableFees,
    valueUsd: volatileAmount * price + stableAmount,
    delta: volatileAmount,
    amountsAt,
  }
}

// The middle of the range (geometric), the default entry when the deposit price is not known.
export const rangeMid = (o: Oriented) => Math.sqrt(o.lower * o.upper)

// IL vs HODL in USD at the current price, had the liquidity been added at `entry`: LP value minus the value of
// simply holding what was deposited. Fees not included (shown apart). Always <= 0 for a v3 position.
export function ilVsHodl(o: Oriented, entry: number): { lpUsd: number; hodlUsd: number; ilUsd: number; ilPct: number } {
  const at = o.amountsAt(entry)
  const hodlUsd = at.volatileAmount * o.price + at.stableAmount
  const lpUsd = o.valueUsd
  const ilUsd = lpUsd - hodlUsd
  return { lpUsd, hodlUsd, ilUsd, ilPct: hodlUsd > 0 ? (ilUsd / hodlUsd) * 100 : 0 }
}
