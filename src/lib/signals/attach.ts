// News sources pinned to a chat session (Track 3): attach, remove, the stored-shape check and the intent's "why".
// Pure. Stored sources came from third parties and from localStorage: only well-formed ones on the outlet allowlist
// survive a read, so a link the page renders is always https on one of the four outlets.
import type { Session } from "../chatStore.ts"
import type { Draft } from "../draft.ts"
import { pct } from "../format.ts"
import { DRIFT_ALERT_PCT } from "../hedge.ts"
import { citeWhy } from "./cite.ts"
import { MAX_EXCERPT, newsSourceOfUrl, sameArticle } from "./news.ts"
import type { AttachedSource } from "./types.ts"

// The explain route takes at most five sources (the server explain parser); a session pins at most that many.
export const MAX_ATTACHED = 5

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const isText = (x: unknown, max: number): x is string => typeof x === "string" && x.trim() !== "" && x.length <= max

// The explain route's caps: title 200, outlet 40, url 500, excerpt 600, date 40.
export function isAttachedSource(x: unknown): x is AttachedSource {
  return (
    isRecord(x) &&
    isText(x.title, 200) &&
    isText(x.sourceName, 40) &&
    isText(x.url, 500) &&
    newsSourceOfUrl(x.url) !== null &&
    (x.excerpt === undefined || (typeof x.excerpt === "string" && x.excerpt.length <= MAX_EXCERPT)) &&
    (x.publishedAt === undefined || x.publishedAt === null || isText(x.publishedAt, 40))
  )
}

// Keeps the well-formed sources of a stored list, at most five. Anything else reads as none.
export const cleanSources = (x: unknown): AttachedSource[] => (Array.isArray(x) ? x.filter(isAttachedSource).slice(0, MAX_ATTACHED) : [])

export const isAttached = (s: Session, url: string) => (s.sources ?? []).some((x) => sameArticle(x.url, url))

// Pins a source to the session (once per article, at most five). Returns the session unchanged when it cannot.
export function attachSource(s: Session, src: AttachedSource, now: number): Session {
  const list = s.sources ?? []
  if (!isAttachedSource(src) || isAttached(s, src.url) || list.length >= MAX_ATTACHED) return s
  return { ...s, sources: [...list, src], updatedAt: now }
}

export function detachSource(s: Session, url: string, now: number): Session {
  return { ...s, sources: (s.sources ?? []).filter((x) => x.url !== url), updatedAt: now }
}

// "Why: drift +30.00% over the 2% threshold · citing CoinDesk: '…' (Dec 5)". The citation only when a source mentions the underlying.
export function intentWhy(d: Draft, sources: AttachedSource[]): string {
  const cite = citeWhy(sources, d.underlying)
  return `Why: drift ${pct(d.driftBefore)} over the ${DRIFT_ALERT_PCT}% threshold${cite ? ` · ${cite}` : ""}`
}
