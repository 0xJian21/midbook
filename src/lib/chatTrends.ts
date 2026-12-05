// The Polymarket step of a chat turn (Track 4): trending markets for the read's underlyings, turned into
// preview-only suggestions. Read-only: one GET to /api/polymarket/trending. Nothing here signs or orders, and no
// suggestion can be executed (Polymarket has no testnet; Midbook executes on Hyperliquid testnet only).
import { addMessage, findSession, newId, patchMessage, updateSession, type Session, type TrendsMessage } from "./chatStore"
import { DEMO_PORTFOLIO } from "./demo"
import { groupLegs, type HedgeGroup } from "./hedge"
import { fetchTrending } from "./signals/polymarket"
import { MIN_EXPOSURE_USD, suggestHedges } from "./signals/suggest"
import { failedStep, noUnderlyingsStep, pickSuggestions, trendsStep, trendUnderlyings } from "./signals/trends"

const TIMEOUT_MS = 12_000
export const NO_MATCH_TEXT = `No suggestion: none of these markets lines up with a net long or short over $${MIN_EXPOSURE_USD} here (a balanced hedge has nothing left to offset).`

function lastCheckOk(s: Session): boolean {
  const check = s.messages.findLast((m) => m.role === "agent" && m.kind === "check")
  return check?.role === "agent" && check.kind === "check" && check.status === "done"
}

function patch(sessionId: string, id: string, change: (m: TrendsMessage) => TrendsMessage) {
  updateSession(sessionId, (s) => patchMessage<TrendsMessage>(s, id, change, Date.now()))
}

// After a check: matches the read just made. `asked` (the user typed "polymarket" or "trends"): matches the
// session's last read, or the labelled demo portfolio when there is none yet.
export async function checkTrends(sessionId: string, { asked }: { asked: boolean }) {
  const s = findSession(sessionId)
  if (!s) return
  let groups: HedgeGroup[]
  let source: "demo" | "live"
  if (s.snapshot && lastCheckOk(s)) {
    groups = s.snapshot.groups
    source = s.target?.kind === "demo" ? "demo" : "live"
  } else if (asked) {
    groups = groupLegs(DEMO_PORTFOLIO.positions, DEMO_PORTFOLIO.balances, DEMO_PORTFOLIO.markets)
    source = "demo"
    const text = "No portfolio is read in this chat yet, so I matched Polymarket trends against the demo portfolio (demo positions, live markets)."
    updateSession(sessionId, (x) => addMessage(x, { id: newId(), at: Date.now(), role: "agent", kind: "text", text }, Date.now()))
  } else {
    return
  }

  const id = newId()
  const message: TrendsMessage = { id, at: Date.now(), role: "agent", kind: "trends", source, status: "running", suggestions: [] }
  updateSession(sessionId, (x) => addMessage(x, message, Date.now()))
  const underlyings = trendUnderlyings(groups)
  if (underlyings.length === 0) return patch(sessionId, id, (m) => ({ ...m, status: "done", step: noUnderlyingsStep() }))
  try {
    const { markets } = await fetchTrending(underlyings, AbortSignal.timeout(TIMEOUT_MS))
    const suggestions = pickSuggestions(suggestHedges(groups, markets, { limit: markets.length * groups.length }))
    const note = markets.length > 0 && suggestions.length === 0 ? NO_MATCH_TEXT : undefined
    patch(sessionId, id, (m) => ({ ...m, status: "done", step: trendsStep(markets, underlyings), suggestions, note }))
  } catch (e) {
    const error = e instanceof DOMException && e.name === "TimeoutError" ? "the request timed out" : e instanceof Error ? e.message : String(e)
    patch(sessionId, id, (m) => ({ ...m, status: "error", step: failedStep(error), error }))
  }
}
