// Runs one chat turn against the real tools: the Hyperliquid info API (read-only), /api/explain and, for a
// fix, the M4/M6 draft plus its "drafted" audit post (which returns the in-memory approval token).
// Every step writes its result into the session store, so the page only renders.
import { postDraftEvent } from "./audit/postEvent"
import { analyse, targetLabel } from "./chatAgent"
import { checkTrends } from "./chatTrends"
import { BAD_ADDRESS_TEXT, HELP_TEXT, NEED_ADDRESS_TEXT, SECRET_TEXT, TRUST_TEXT, routeMessage } from "./chatRoute"
import {
  addMessage,
  findSession,
  newId,
  patchMessage,
  updateSession,
  type AgentMessage,
  type ChatTarget,
  type CheckMessage,
  type ExplainMessage,
  type Session,
} from "./chatStore"
import { DEMO_PORTFOLIO } from "./demo"
import { decideAndEmit, draftHedgeFix, type Draft } from "./draft"
import { buildExplainInput, templateExplanation } from "./explain"
import { requestExplanation } from "./explainClient"
import type { HedgeGroup } from "./hedge"
import { loadPermissions, policyFor } from "./permissions"
import { fetchPortfolio } from "./hyperliquid"
import { relevantSources } from "./signals/cite"

const scopeOf = (t: ChatTarget | undefined): "demo" | "live" => (t?.kind === "demo" ? "demo" : "live")

// An agent message before it gets its id, time and role (distributed over the message kinds).
type NewAgentMessage = AgentMessage extends infer M ? (M extends AgentMessage ? Omit<M, "id" | "at" | "role"> : never) : never

function say(sessionId: string, m: NewAgentMessage): string {
  const id = newId()
  updateSession(sessionId, (s) => addMessage(s, { ...m, id, at: Date.now(), role: "agent" } as AgentMessage, Date.now()))
  return id
}

const sayText = (sessionId: string, text: string, extra: { tone?: "info" | "alert"; action?: "fix" | "prediction" } = {}) =>
  say(sessionId, { kind: "text", text, ...extra })

function patch<M extends AgentMessage>(sessionId: string, id: string, change: (m: M) => M) {
  updateSession(sessionId, (s) => patchMessage<M>(s, id, change, Date.now()))
}

// userInitiated: the turn comes from the user's own send or click. Only then is a fix stated (and its
// drafted event posted); a turn started by a link (?demo=1, ?address=) offers a button instead.
export async function sendMessage(sessionId: string, text: string, { userInitiated }: { userInitiated: boolean }) {
  const s = findSession(sessionId)
  if (!s) return
  updateSession(sessionId, (x) => addMessage(x, { id: newId(), at: Date.now(), role: "user", text }, Date.now()))
  const intent = routeMessage(text, s.target !== undefined)
  switch (intent.kind) {
    case "secret":
      return void sayText(sessionId, SECRET_TEXT, { tone: "alert" })
    case "help":
      return void sayText(sessionId, HELP_TEXT)
    case "trust":
      return void sayText(sessionId, TRUST_TEXT)
    case "prediction":
      return void sayText(sessionId, predictionText(s.target), { action: "prediction" })
    case "bad_address":
      return void sayText(sessionId, BAD_ADDRESS_TEXT, { tone: "alert" })
    case "need_address":
      return void sayText(sessionId, NEED_ADDRESS_TEXT)
    case "check":
      return runCheck(sessionId, { kind: "address", address: intent.address }, userInitiated).then(() => checkTrends(sessionId, { asked: false }))
    case "demo":
      return runCheck(sessionId, { kind: "demo" }, userInitiated).then(() => checkTrends(sessionId, { asked: false }))
    case "recheck":
      return runCheck(sessionId, s.target!, userInitiated).then(() => checkTrends(sessionId, { asked: false }))
    case "trends":
      return checkTrends(sessionId, { asked: true })
    case "explain":
      return explainFocus(sessionId)
    case "fix":
      return void stateFix(sessionId)
  }
}

// The template opens on /app/prediction, pre-filled from this session (see Chat.tsx TextView).
const predictionText = (t: ChatTarget | undefined) =>
  `${t ? `Here is the perp + prediction-market hedge for ${targetLabel(t)}` : "Here is the perp + prediction-market hedge template"}: ` +
  "a Hyperliquid perp leg plus a Polymarket outcome that pays on the move the perp loses on, with the combined payoff. " +
  "Only the perp leg executes, on Hyperliquid testnet, after your single-use approval. The Polymarket leg is a preview." +
  (t ? "" : " Paste an address first to pre-fill it from your positions.")

async function runCheck(sessionId: string, target: ChatTarget, userInitiated: boolean) {
  updateSession(sessionId, (s) => ({ ...s, target }))
  const id = say(sessionId, { kind: "check", target, status: "running", steps: [] })
  let portfolio
  try {
    portfolio = target.kind === "demo" ? DEMO_PORTFOLIO : await fetchPortfolio(target.address, new AbortController().signal)
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e)
    patch<CheckMessage>(sessionId, id, (m) => ({
      ...m,
      status: "error",
      error,
      steps: [{ id: "read", title: "Read Hyperliquid positions", result: "Failed", detail: [error], status: "error" }],
    }))
    return
  }
  const rules = loadPermissions()
  const a = analyse(portfolio, Date.now(), undefined, rules)
  patch<CheckMessage>(sessionId, id, (m) => ({ ...m, status: "done", steps: a.steps, headline: a.headline }))
  updateSession(sessionId, (s) => ({ ...s, snapshot: a.snapshot }))
  if (a.headline.groups === 0) {
    sayText(sessionId, `I found no spot + perp short pairs in ${targetLabel(target)}, so there is no hedge to keep in line yet.`)
    return
  }
  await explainFocus(sessionId)
  if (!a.fix) {
    sayText(sessionId, `Nothing to fix: every hedge group is within ${rules.driftPct}% drift. Ask me to check again any time.`)
    return
  }
  if (userInitiated) statePlan(sessionId, a.fix)
  else sayText(sessionId, `I can state a fix for ${a.fix.underlying} as an intent for you to approve.`, { action: "fix" })
}

function focusGroup(s: Session): HedgeGroup | undefined {
  return s.snapshot?.groups.find((g) => g.underlying === s.snapshot?.focus)
}

export async function explainFocus(sessionId: string) {
  const s = findSession(sessionId)
  const g = s && focusGroup(s)
  if (!s?.snapshot || !g) return void sayText(sessionId, NEED_ADDRESS_TEXT)
  // Only the attached sources that mention this underlying go to the explainer, as untrusted data.
  const sources = relevantSources(s.sources ?? [], g.underlying)
  const input = { ...buildExplainInput(g, s.snapshot.account), ...(sources.length ? { sources } : {}) }
  const id = say(sessionId, {
    kind: "explain",
    underlying: g.underlying,
    source: scopeOf(s.target),
    state: { status: "loading" },
    ...(sources.length ? { sources } : {}),
  })
  try {
    const { model, ...explanation } = await requestExplanation(input)
    patch<ExplainMessage>(sessionId, id, (m) => ({ ...m, state: { status: "done", explanation, model, unreachable: false } }))
  } catch {
    // The explain service is down: the same rule-based text, built in the browser and labelled so.
    patch<ExplainMessage>(sessionId, id, (m) => ({
      ...m,
      state: { status: "done", explanation: templateExplanation(input), unreachable: true },
    }))
  }
}

// From the portfolio's analysis: read the portfolio in a chat (stating nothing), focus the chosen group, then state
// its fix, at the adjusted size when there is one. Called only from the user's own click.
export async function fixFromPortfolio(sessionId: string, text: string, underlying: string, notionalUsd?: number) {
  await sendMessage(sessionId, text, { userInitiated: false })
  updateSession(sessionId, (s) => (s.snapshot ? { ...s, snapshot: { ...s.snapshot, focus: underlying } } : s))
  return stateFix(sessionId, notionalUsd)
}

// States the fix for the focus group (optionally at a fixed USD notional, the Adjust size) and posts its
// drafted event. Called only from the user's own send or click.
export function stateFix(sessionId: string, notionalUsd?: number): boolean {
  const s = findSession(sessionId)
  const g = s && focusGroup(s)
  const rules = loadPermissions()
  const draft = g ? draftHedgeFix(g, policyFor(rules), undefined, Date.now(), notionalUsd) : null
  if (!draft) {
    sayText(sessionId, s?.snapshot ? `Nothing to fix: the hedge is within ${rules.driftPct}% drift or the size rounds to zero.` : NEED_ADDRESS_TEXT)
    return false
  }
  statePlan(sessionId, draft)
  return true
}

function statePlan(sessionId: string, draft: Draft) {
  const s = findSession(sessionId)
  const group = s?.snapshot?.groups.find((g) => g.underlying === draft.underlying)
  if (!s || !group) return
  const source = scopeOf(s.target)
  say(sessionId, { kind: "plan", source, draft, group })
  void postDraftEvent({ type: "drafted", draft }, source)
}

// Approve or reject from the intent card: records the decision and posts it (approve carries the token).
export function decidePlan(sessionId: string, planId: string, draft: Draft, to: "approved" | "rejected", source: "demo" | "live") {
  const next = decideAndEmit(draft, to, Date.now(), (e) => void postDraftEvent(e, source))
  // The "why" keeps the sources it cited at the decision, whatever is attached later.
  const cited = relevantSources(findSession(sessionId)?.sources ?? [], draft.underlying)
  if (next !== draft) patch(sessionId, planId, (m) => (m.kind === "plan" ? { ...m, draft: next, cited } : m))
}
