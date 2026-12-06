// Read-only DeFi reads for the LP and margin page (v4 Track 5), over the same keyless Ethereum RPC as the quote:
// Uniswap v3 LP positions of one owner (range, amounts, uncollected fees) and Aave v3 rates for the margin loop.
// eth_call only: no key, no signing, nothing is sent. Every answer is decoded and bounded before it is used.
import { decodeFunctionResult, encodeFunctionData, parseAbi, type Hex } from "viem"
import { ethCall } from "../eth.ts"

export const NPM = "0xC36442b4a4522E871399CD717aBDD847Ab11FE88"
const FACTORY = "0x1F98431c8aD98523631AE4a59f267346ea31F984"
const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11"
const AAVE_DATA = "0x7B4EB56E7CD4b454BA8ff71E4518426369a138a3"
export const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2"
export const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"
// Newest first, at most this many positions are read (each live one costs a fee call).
const MAX_POSITIONS = 12
const MAX_U128 = (1n << 128n) - 1n

const npm = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function tokenOfOwnerByIndex(address,uint256) view returns (uint256)",
  "function positions(uint256) view returns (uint96,address,address,address,uint24,int24,int24,uint128,uint256,uint256,uint128,uint128)",
  "function collect((uint256 tokenId,address recipient,uint128 amount0Max,uint128 amount1Max)) returns (uint256,uint256)",
])
const factory = parseAbi(["function getPool(address,address,uint24) view returns (address)"])
const pool = parseAbi(["function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)"])
const erc20 = parseAbi(["function symbol() view returns (string)", "function decimals() view returns (uint8)"])
const mc = parseAbi(["function aggregate3((address target,bool allowFailure,bytes callData)[]) view returns ((bool success,bytes returnData)[])"])
const aave = parseAbi([
  "function getReserveConfigurationData(address) view returns (uint256,uint256,uint256,uint256,uint256,bool,bool,bool,bool,bool)",
  "function getReserveData(address) view returns (uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint256,uint40)",
])

type Rpc = { fetch: typeof fetch; rpcUrl?: string }
export type DefiError = "rpc_failed" | "bad_response"
class Fail extends Error {
  code: DefiError
  constructor(code: DefiError) {
    super(code)
    this.code = code
  }
}

async function call(to: string, data: Hex, rpc: Rpc & { from?: string }): Promise<Hex> {
  const r = await ethCall(to, data, rpc)
  if (!r.ok || typeof r.result !== "string" || !/^0x[0-9a-fA-F]*$/.test(r.result)) throw new Fail(r.ok ? "bad_response" : "rpc_failed")
  return r.result as Hex
}

// Many view calls in one eth_call. A failed sub-call comes back as null.
async function multi(calls: { target: string; data: Hex }[], rpc: Rpc): Promise<(Hex | null)[]> {
  if (calls.length === 0) return []
  const data = encodeFunctionData({ abi: mc, functionName: "aggregate3", args: [calls.map((c) => ({ target: c.target as Hex, allowFailure: true, callData: c.data }))] })
  const out = decodeFunctionResult({ abi: mc, functionName: "aggregate3", data: await call(MULTICALL3, data, rpc) })
  return out.map((r) => (r.success ? r.returnData : null))
}

export type Token = { address: string; symbol: string; decimals: number }
export type LpPosition = {
  tokenId: string
  token0: Token
  token1: Token
  fee: number
  tickLower: number
  tickUpper: number
  tick: number
  // token1 per token0, in whole units.
  price: number
  priceLower: number
  priceUpper: number
  liquidity: string
  amount0: number
  amount1: number
  fees0: number
  fees1: number
}

const tickPrice = (tick: number, d0: number, d1: number) => 1.0001 ** tick * 10 ** (d0 - d1)

// The token amounts of liquidity L at sqrt price sp (raw), between sqrt prices sa and sb.
export function amountsOf(liquidity: number, sp: number, sa: number, sb: number): [number, number] {
  if (sp <= sa) return [(liquidity * (sb - sa)) / (sa * sb), 0]
  if (sp >= sb) return [0, liquidity * (sb - sa)]
  return [(liquidity * (sb - sp)) / (sp * sb), liquidity * (sp - sa)]
}

export async function readLpPositions(owner: string, rpc: Rpc): Promise<{ ok: true; positions: LpPosition[] } | { ok: false; error: DefiError }> {
  try {
    const o = owner as Hex
    const n = decodeFunctionResult({ abi: npm, functionName: "balanceOf", data: await call(NPM, encodeFunctionData({ abi: npm, functionName: "balanceOf", args: [o] }), rpc) })
    const count = Number(n > 200n ? 200n : n)
    // Newest are last: read the ids from the end, then keep the ones with liquidity.
    const idx = Array.from({ length: count }, (_, i) => BigInt(count - 1 - i))
    const ids = (await multi(idx.map((i) => ({ target: NPM, data: encodeFunctionData({ abi: npm, functionName: "tokenOfOwnerByIndex", args: [o, i] }) })), rpc))
      .filter((x): x is Hex => x !== null)
      .map((d) => decodeFunctionResult({ abi: npm, functionName: "tokenOfOwnerByIndex", data: d }))
    const raw = await multi(ids.map((id) => ({ target: NPM, data: encodeFunctionData({ abi: npm, functionName: "positions", args: [id] }) })), rpc)
    const live = ids
      .map((id, i) => ({ id, p: raw[i] ? decodeFunctionResult({ abi: npm, functionName: "positions", data: raw[i]! }) : null }))
      .filter((x): x is { id: bigint; p: NonNullable<typeof x.p> } => x.p !== null && x.p[7] > 0n)
      .slice(0, MAX_POSITIONS)
    if (live.length === 0) return { ok: true, positions: [] }

    const tokens = [...new Set(live.flatMap(({ p }) => [p[2], p[3]]))]
    const poolKeys = live.map(({ p }) => ({ target: FACTORY, data: encodeFunctionData({ abi: factory, functionName: "getPool", args: [p[2], p[3], p[4]] }) }))
    const meta = await multi(
      [
        ...tokens.flatMap((t) => [
          { target: t, data: encodeFunctionData({ abi: erc20, functionName: "symbol" }) },
          { target: t, data: encodeFunctionData({ abi: erc20, functionName: "decimals" }) },
        ]),
        ...poolKeys,
      ],
      rpc,
    )
    const info = new Map<string, Token>()
    tokens.forEach((t, i) => {
      const s = meta[2 * i]
      const d = meta[2 * i + 1]
      const symbol = s ? decodeFunctionResult({ abi: erc20, functionName: "symbol", data: s }) : "?"
      const decimals = d ? decodeFunctionResult({ abi: erc20, functionName: "decimals", data: d }) : 18
      info.set(t, { address: t, symbol: /^[\w.+-]{1,16}$/.test(symbol) ? symbol : "?", decimals })
    })
    const pools = meta.slice(2 * tokens.length).map((d) => (d ? decodeFunctionResult({ abi: factory, functionName: "getPool", data: d }) : null))
    const slots = await multi(pools.map((a) => ({ target: a ?? FACTORY, data: encodeFunctionData({ abi: pool, functionName: "slot0" }) })), rpc)
    // Uncollected fees: a static collect, called as the owner. One call each: a multicall would not be the owner.
    const fees = await Promise.all(
      live.map(async ({ id }) => {
        const data = encodeFunctionData({ abi: npm, functionName: "collect", args: [{ tokenId: id, recipient: o, amount0Max: MAX_U128, amount1Max: MAX_U128 }] })
        const r = await ethCall(NPM, data, { ...rpc, from: owner })
        return r.ok && typeof r.result === "string" ? decodeFunctionResult({ abi: npm, functionName: "collect", data: r.result as Hex }) : null
      }),
    )

    const positions: LpPosition[] = []
    live.forEach(({ id, p }, i) => {
      const slot = slots[i] && pools[i] ? decodeFunctionResult({ abi: pool, functionName: "slot0", data: slots[i]! }) : null
      if (!slot) return
      const t0 = info.get(p[2])!
      const t1 = info.get(p[3])!
      const sp = Number(slot[0]) / 2 ** 96
      const [a0, a1] = amountsOf(Number(p[7]), sp, Math.sqrt(1.0001 ** p[5]), Math.sqrt(1.0001 ** p[6]))
      const f = fees[i]
      positions.push({
        tokenId: id.toString(),
        token0: t0,
        token1: t1,
        fee: p[4],
        tickLower: p[5],
        tickUpper: p[6],
        tick: slot[1],
        price: sp * sp * 10 ** (t0.decimals - t1.decimals),
        priceLower: tickPrice(p[5], t0.decimals, t1.decimals),
        priceUpper: tickPrice(p[6], t0.decimals, t1.decimals),
        liquidity: p[7].toString(),
        amount0: a0 / 10 ** t0.decimals,
        amount1: a1 / 10 ** t1.decimals,
        fees0: f ? Number(f[0]) / 10 ** t0.decimals : 0,
        fees1: f ? Number(f[1]) / 10 ** t1.decimals : 0,
      })
    })
    return { ok: true, positions }
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.code }
    return { ok: false, error: "bad_response" }
  }
}

export type AaveRates = { wethSupplyApr: number; wethLtv: number; wethLiquidationThreshold: number; usdcBorrowApr: number }

const RAY = 1e27
export async function readAaveRates(rpc: Rpc): Promise<{ ok: true; rates: AaveRates } | { ok: false; error: DefiError }> {
  try {
    const [cfg, weth, usdc] = await multi(
      [
        { target: AAVE_DATA, data: encodeFunctionData({ abi: aave, functionName: "getReserveConfigurationData", args: [WETH] }) },
        { target: AAVE_DATA, data: encodeFunctionData({ abi: aave, functionName: "getReserveData", args: [WETH] }) },
        { target: AAVE_DATA, data: encodeFunctionData({ abi: aave, functionName: "getReserveData", args: [USDC] }) },
      ],
      rpc,
    )
    if (!cfg || !weth || !usdc) return { ok: false, error: "bad_response" }
    const c = decodeFunctionResult({ abi: aave, functionName: "getReserveConfigurationData", data: cfg })
    const w = decodeFunctionResult({ abi: aave, functionName: "getReserveData", data: weth })
    const u = decodeFunctionResult({ abi: aave, functionName: "getReserveData", data: usdc })
    return {
      ok: true,
      rates: {
        wethSupplyApr: (Number(w[5]) / RAY) * 100,
        wethLtv: Number(c[1]) / 100,
        wethLiquidationThreshold: Number(c[2]) / 100,
        usdcBorrowApr: (Number(u[6]) / RAY) * 100,
      },
    }
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.code }
    return { ok: false, error: "bad_response" }
  }
}
