import { describe, expect, it } from "vitest"
import { citation, citeWhy, relevantSources, sourcesLine } from "./cite"
import type { AttachedSource } from "./types"

const src = (title: string, extra: Partial<AttachedSource> = {}): AttachedSource => ({
  title,
  url: "https://www.coindesk.com/x",
  sourceName: "CoinDesk",
  publishedAt: "2026-12-05T03:00:00.000Z",
  ...extra,
})

const etf = src("ETH ETF outflows deepen as ether slides below $1,400 for the first time since 2023")
const btc = src("Bitcoin treasuries buy the dip", { sourceName: "The Block", publishedAt: "2026-12-04T22:50:41.000Z" })
const quiet = src("Fed holds rates", { sourceName: "Decrypt", publishedAt: null, excerpt: "Ethereum and other risk assets were flat after the decision." })

describe("citation", () => {
  it("clips the title to 60 characters at a word and adds the UTC day", () => {
    expect(citation(etf)).toBe("CoinDesk: “ETH ETF outflows deepen as ether slides below $1,400 for …” (Dec 5)")
    expect(citation(btc)).toBe("The Block: “Bitcoin treasuries buy the dip” (Dec 4)")
  })

  it("drops a missing or bad date and collapses whitespace", () => {
    expect(citation(src("a\n\nb", { publishedAt: "yesterday" }))).toBe("CoinDesk: “a b”")
  })
})

describe("relevantSources", () => {
  it("keeps sources that mention the underlying, title matches first", () => {
    expect(relevantSources([quiet, btc, etf], "ETH")).toEqual([etf, quiet])
    expect(relevantSources([quiet, btc, etf], "BTC")).toEqual([btc])
    expect(relevantSources([quiet, btc, etf], "SOL")).toEqual([])
  })

  it("cites at most three and ignores an unknown underlying", () => {
    expect(relevantSources([etf, etf, etf, etf], "ETH")).toHaveLength(3)
    expect(relevantSources([etf], "DOGE")).toEqual([])
  })
})

describe("sourcesLine", () => {
  it("lists the relevant sources", () => {
    expect(sourcesLine([btc, etf], "BTC")).toBe("Sources: The Block: “Bitcoin treasuries buy the dip” (Dec 4).")
  })

  it("says when none of the attached sources apply, and is null with none attached", () => {
    expect(sourcesLine([btc], "HYPE")).toBe("Sources: none of the attached sources mention HYPE.")
    expect(sourcesLine([], "HYPE")).toBeNull()
  })
})

describe("citeWhy", () => {
  it("joins citations into a why fragment", () => {
    expect(citeWhy([etf, quiet], "ETH")).toBe(
      "citing CoinDesk: “ETH ETF outflows deepen as ether slides below $1,400 for …” (Dec 5) and Decrypt: “Fed holds rates”",
    )
    expect(citeWhy([btc], "ETH")).toBeNull()
  })
})

describe("quoted headlines", () => {
  it("keeps a headline's own single quotes inside the double-quoted citation", async () => {
    const { citation } = await import("./cite")
    const line = citation({ title: "‘Memecoins had to walk’ so RWAs could run", url: "https://cointelegraph.com/news/x", sourceName: "Cointelegraph" })
    expect(line).toBe("Cointelegraph: “‘Memecoins had to walk’ so RWAs could run”")
  })
})
