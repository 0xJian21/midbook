// Closes the testnet account's whole open perp position in ONE named coin with exactly one
// reduce-only IOC, through the same pinned-testnet builder, signer guard and $500 cap as /api/execute.
// Hyperliquid TESTNET only. Prints only the order id, status, filled size and average price.
// Usage: pnpm hl:close --coin SOL   (the operator runs this, with HL_TESTNET_* in .env)
import { parseArgs } from "node:util"
import { MAX_ORDER_USD } from "../server/execute/ledger.ts"
import {
  buildOrder,
  info,
  notionalUsd,
  perpMarket,
  postExchange,
  readOrderOutcome,
  roundPrice,
  SLIPPAGE,
  signL1,
  type TypedDataSigner,
  worstFillPrice,
} from "../server/hl/exchange.ts"
import { demoSigner } from "../server/hl/signer.ts"

const USAGE = "usage: pnpm hl:close --coin SOL"
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/

export function parseCoin(argv: string[]): string {
  const { values } = parseArgs({ args: argv, options: { coin: { type: "string" } } })
  if (!values.coin || !/^[A-Za-z0-9]{1,20}$/.test(values.coin)) throw new Error(USAGE)
  return values.coin
}

// Returns the lines to print. Nothing in them comes from the env or names an address.
export async function closePosition(
  coin: string,
  deps: { user: string | undefined; signer: TypedDataSigner; fetch: typeof globalThis.fetch; now: () => number },
): Promise<string[]> {
  if (!deps.user || !ADDRESS_RE.test(deps.user)) return ["refused: HL_TESTNET_MASTER_ADDRESS is not set to an address"]
  const state = (await info({ type: "clearinghouseState", user: deps.user }, deps.fetch)) as {
    assetPositions?: { position?: { coin?: unknown; szi?: unknown } }[]
  } | null
  const position = state?.assetPositions?.find((p) => p.position?.coin === coin)?.position
  const szi = Number(position?.szi)
  if (!position || !Number.isFinite(szi) || szi === 0) return [`no open ${coin} position`]

  const m = await perpMarket(coin, deps.fetch)
  const isBuy = szi < 0
  const size = Math.abs(szi)
  const price = roundPrice(m.mid * (isBuy ? 1 + SLIPPAGE : 1 - SLIPPAGE), m.szDecimals)
  if (notionalUsd(size, worstFillPrice(m.mid, price, isBuy)) > MAX_ORDER_USD) return [`refused: closing costs more than the $${MAX_ORDER_USD} per-order cap`]

  const action = buildOrder({ asset: m.asset, isBuy, price, size, reduceOnly: true })
  const outcome = readOrderOutcome(await postExchange(await signL1(deps.signer, action, deps.now()), deps.fetch))
  if (outcome.status === "error") return [`status: error (${outcome.error})`]
  if (outcome.status === "resting") return [`order id: ${outcome.orderId}`, "status: resting"]
  return [`order id: ${outcome.orderId}`, "status: filled", `filled size: ${outcome.filledSize}`, `average price: ${outcome.avgPrice}`]
}

async function main() {
  let lines: string[]
  try {
    const coin = parseCoin(process.argv.slice(2))
    lines = await closePosition(coin, {
      user: process.env.HL_TESTNET_MASTER_ADDRESS,
      signer: demoSigner(),
      fetch,
      now: Date.now,
    })
  } catch (e) {
    // Fixed codes and the usage line only; never a raw error that could carry key or address text.
    lines = [e instanceof Error && (e.message === USAGE || /^[a-z_]+$/.test(e.message)) ? `refused: ${e.message}` : "refused: internal_error"]
    process.exitCode = 1
  }
  if (/^(refused|status: error)/.test(lines[0])) process.exitCode = 1
  for (const l of lines) console.log(l)
}

if (import.meta.main) await main()
