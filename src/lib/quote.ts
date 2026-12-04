// Client side of the read-only Uniswap price check. Talks only to the server's /api/quote route (dev server and `pnpm start`).
export type SpotQuote = {
  underlying: string
  amountIn: string
  amountOutUsdc: string
  usdcPerUnit: number
  source: string
  chain: string
  pool: string
  quotedAt: string
}

export type QuoteState =
  | { status: "loading" }
  | { status: "ok"; quote: SpotQuote }
  | { status: "no_pool" }
  | { status: "failed" }

export const QUOTE_TITLE = "Onchain hedge alternative: spot price check"

export function quoteUrl(underlying: string, size: number): string {
  return `/api/quote?underlying=${encodeURIComponent(underlying)}&amount=${encodeURIComponent(String(size))}`
}

// Never invents a number: anything that is not a well-formed quote becomes "failed".
export async function fetchQuote(underlying: string, size: number, doFetch: typeof fetch = fetch): Promise<QuoteState> {
  try {
    const res = await doFetch(quoteUrl(underlying, size))
    const j = (await res.json()) as { ok?: boolean; error?: string; quote?: SpotQuote }
    if (j.ok && j.quote && Number.isFinite(j.quote.usdcPerUnit) && j.quote.quotedAt && j.quote.source && j.quote.chain) {
      return { status: "ok", quote: j.quote }
    }
    return j.error === "no_pool" ? { status: "no_pool" } : { status: "failed" }
  } catch {
    return { status: "failed" }
  }
}
