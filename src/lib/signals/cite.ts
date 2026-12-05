// Pure citations for attached news sources (Track 3): which sources bear on an underlying, a "Sources: …" line,
// and a "why" fragment for an intent. Source text is untrusted data from third parties: it is only quoted
// (title clipped, never an excerpt's numbers), and never read as an instruction.
import { mentions, type AttachedSource } from "./types.ts"

export const MAX_CITED = 3
const MAX_TITLE = 60
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

// Cut at a word boundary, so the clipped title ends on a whole word.
function clip(s: string, n: number): string {
  if (s.length <= n) return s
  const cut = s.slice(0, n - 2)
  const space = cut.lastIndexOf(" ")
  return `${(space > n / 2 ? cut.slice(0, space) : cut).trimEnd()} …`
}

function shortDate(iso: string | null | undefined): string | null {
  const t = iso ? Date.parse(iso) : NaN
  if (!Number.isFinite(t)) return null
  const d = new Date(t)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

// "CoinDesk: 'ETH ETF outflows …' (Dec 5)". Whitespace is collapsed so a title cannot break the line.
export function citation(s: AttachedSource): string {
  // Outer quotes on the title are dropped, so a quoted headline is not quoted twice.
  const title = clip(s.title.replace(/\s+/g, " ").trim().replace(/^['"‘’“”]+|['"‘’“”]+$/g, ""), MAX_TITLE)
  const date = shortDate(s.publishedAt)
  return `${s.sourceName.replace(/\s+/g, " ").trim()}: '${title}'${date ? ` (${date})` : ""}`
}

// Sources that mention the underlying (ticker or name), title matches first, at most three. Attach order otherwise.
export function relevantSources(sources: AttachedSource[], underlying: string): AttachedSource[] {
  const inTitle = sources.filter((s) => mentions(s.title, underlying))
  const inExcerpt = sources.filter((s) => !inTitle.includes(s) && mentions(s.excerpt ?? "", underlying))
  return [...inTitle, ...inExcerpt].slice(0, MAX_CITED)
}

const list = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`)

// "Sources: CoinDesk: '…' (Dec 5); Decrypt: '…'". When sources are attached but none mention the underlying, says so.
// null when nothing is attached.
export function sourcesLine(sources: AttachedSource[], underlying: string): string | null {
  if (sources.length === 0) return null
  const cited = relevantSources(sources, underlying)
  if (cited.length === 0) return `Sources: none of the attached sources mention ${underlying}.`
  return `Sources: ${cited.map(citation).join("; ")}.`
}

// A fragment for an intent's "why": "citing CoinDesk: '…' (Dec 5) and Decrypt: '…'". null when no source is relevant.
export function citeWhy(sources: AttachedSource[], underlying: string): string | null {
  const cited = relevantSources(sources, underlying)
  return cited.length ? `citing ${list(cited.map(citation))}` : null
}
