// Runs one chat turn against the real tools: the Hyperliquid info API (read-only), /api/explain and, for a
// fix, the M4/M6 draft plus its "drafted" audit post (which returns the in-memory approval token).
// Every step writes its result into the session store, so the page only renders.
import { parseWatchlist, watchlistKey } from "./watchlist"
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
import { attachSource } from "./signals/attach"
import { asksForSecret } from "./policy/screen"
import { streamChat, type ChatAttachment, type ChatEvent } from "./chatClient"
import { readWalletSession } from "./walletSession"
import { DEFAULT_PERMISSIONS } from "./permissions"
import { DEFAULT_PERP_USD } from "./predictionHedge"
import type { AgentStep, AgentTurnMessage } from "./chatStore"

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
// The server sends a fixed code when a tool fails; this is the text the step shows.
const TOOL_ERRORS: Record<string, string> = {
  upstream_error: "The source did not answer.",
  upstream_timeout: "The source took too long.",
  body_too_large: "The source sent too much data.",
}

export async function sendMessage(
  sessionId: string,
  text: string,
  { userInitiated, attachments = [] }: { userInitiated: boolean; attachments?: ChatAttachment[] },
) {
  const s = findSession(sessionId)
  if (!s) return
  updateSession(sessionId, (x) => {
    let next = addMessage(x, { id: newId(), at: Date.now(), role: "user", text, ...(attachments.length ? { attachments } : {}) }, Date.now())
    // Attached stories are pinned to the chat, so explain and the intent's why can cite them.
    for (const a of attachments) if (a.kind === "news") next = attachSource(next, { title: a.title, url: a.url, sourceName: a.sourceName, ...(a.excerpt ? { excerpt: a.excerpt } : {}) }, Date.now())
    return next
  })
  // A typed message goes to the agent first. A pasted address or the sample portfolio keeps the direct read.
  if (userInitiated && !asksForSecret(text) && !/0x[0-9a-fA-F]{40}/.test(text) && !/\b(demo|sample)\b/i.test(text)) {
    if (await runAgent(sessionId, attachments)) return
  }
  // A chat with no wallet read yet checks the first counted wallet in your book.
  const target = s.target ?? bookTarget()
  const intent = routeMessage(text, target !== undefined)
  switch (intent.kind) {
    case "secret":
      return void sayText(sessionId, SECRET_TEXT, { tone: "alert" })
    case "help":
      return void sayText(sessionId, HELP_TEXT)
    case "trust":
      return void sayText(sessionId, TRUST_TEXT)
    case "prediction": {
      sayText(sessionId, predictionText(s.target))
      const u = findSession(sessionId)?.snapshot?.focus ?? "BTC"
      return void say(sessionId, { kind: "calculator", underlying: u, side: "short", sizeUsd: DEFAULT_PERP_USD, marketId: null })
    }
    case "bad_address":
      return void sayText(sessionId, BAD_ADDRESS_TEXT, { tone: "alert" })
    case "need_address":
      return void sayText(sessionId, NEED_ADDRESS_TEXT)
    // A wallet check stays on Hyperliquid: Polymarket ideas show only when you ask for them.
    case "check":
      return runCheck(sessionId, { kind: "address", address: intent.address }, userInitiated)
    case "demo":
      return runCheck(sessionId, { kind: "demo" }, userInitiated)
    case "recheck":
      return runCheck(sessionId, target!, userInitiated)
    case "trends":
      // Nothing read yet but a wallet in the book: read it, then match trends against it.
      if (!s.snapshot && target) return runCheck(sessionId, target, userInitiated).then(() => checkTrends(sessionId, { asked: false }))
      return checkTrends(sessionId, { asked: true })
    case "explain":
      return explainFocus(sessionId)
    case "fix":
      return void stateFix(sessionId)
  }
}

// The template opens on /app/prediction, pre-filled from this session (see Chat.tsx TextView).
const predictionText = (t: ChatTarget | undefined) =>
  `Here is the perp + prediction-market hedge${t ? ` for ${targetLabel(t)}` : ""}: a Hyperliquid perp plus a Polymarket outcome that pays on the move the perp loses on. ` +
  "Change the legs below; the perp leg runs after your single-use approval, and the Polymarket link opens the market."
function bookTarget(): ChatTarget | undefined {
  const w = parseWatchlist(localStorage.getItem(watchlistKey())).find((e) => e.included)
  return w ? { kind: "address", address: w.address } : undefined
}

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
// fitCaps (the agent's "hedge my BTC"): a full fix over the per-order cap is stated at the cap instead, so the
// first slice can be approved; the card shows the size and the drift it leaves.
export function stateFix(sessionId: string, notionalUsd?: number, fitCaps = false): boolean {
  const s = findSession(sessionId)
  const g = s && focusGroup(s)
  const rules = loadPermissions()
  let draft = g ? draftHedgeFix(g, policyFor(rules), undefined, Date.now(), notionalUsd) : null
  if (g && draft && fitCaps && notionalUsd === undefined && draft.notionalUsd > rules.maxOrderUsd)
    draft = draftHedgeFix(g, policyFor(rules), undefined, Date.now(), rules.maxOrderUsd)
  if (!draft) {
    sayText(
      sessionId,
      !s?.snapshot
        ? NEED_ADDRESS_TEXT
        : !g
          ? `This wallet holds no ${s.snapshot.focus ?? "such"} spot to hedge on Hyperliquid.`
          : `Nothing to fix: the hedge is within ${rules.driftPct}% drift or the size rounds to zero.`,
    )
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

// ---- The model-backed agent (v4) ----

const THINK_MS = 1500
const STEP_MS = 450
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function turnsOf(sessionId: string) {
  const s = findSession(sessionId)
  const out: { role: "user" | "assistant"; content: string }[] = []
  for (const m of s?.messages ?? []) {
    if (m.role === "user") out.push({ role: "user", content: m.text.slice(0, 4000) })
    else if (m.kind === "agent" && m.answer) out.push({ role: "assistant", content: m.answer.slice(0, 4000) })
    else if (m.kind === "text") out.push({ role: "assistant", content: m.text.slice(0, 4000) })
  }
  // The server wants the last turn to be the user's, and at most 16 turns.
  return out.slice(-12)
}

function contextAddress(sessionId: string): string | null {
  // The chat's own wallet, then your book (a Privy sign-in wallet is usually empty), then the sign-in wallet.
  const t = findSession(sessionId)?.target ?? bookTarget()
  if (t?.kind === "address") return t.address
  return readWalletSession()?.address ?? null
}

// Returns false when the agent is not available (no key, unreachable), so the caller answers with the rules.
export async function runAgent(sessionId: string, attachments: ChatAttachment[]): Promise<boolean> {
  const started = Date.now()
  const id = say(sessionId, { kind: "agent", status: "thinking", steps: [] })
  const set = (change: (m: AgentTurnMessage) => AgentTurnMessage) => patch<AgentTurnMessage>(sessionId, id, change)
  const s = findSession(sessionId)
  const pinned: ChatAttachment[] = (s?.sources ?? []).map((x) => ({ kind: "news", title: x.title, url: x.url, sourceName: x.sourceName, ...(x.excerpt ? { excerpt: x.excerpt } : {}) }))
  const seen = new Set(pinned.map((p) => (p.kind === "news" ? p.url : "")))
  const onDemo = s?.target?.kind === "demo"
  const all = [...pinned, ...attachments.filter((a) => a.kind !== "news" || !seen.has(a.url))].slice(0, 8)

  // Events are shown in order with a little pacing: the mascot thinks first, then each card lands, then the answer.
  let shown = 0
  let lastShown = started
  const after: (() => void)[] = []
  const show = async (e: ChatEvent) => {
    const gap = shown === 0 ? THINK_MS - (Date.now() - started) : STEP_MS - (Date.now() - lastShown)
    if (gap > 0 && e.type !== "done") await wait(gap)
    shown++
    lastShown = Date.now()
    apply(e)
  }
  const apply = (e: ChatEvent) => {
    if (e.type === "tool") {
      const step: AgentStep =
        e.status === "running"
          ? { id: e.id, title: e.title, status: "running" }
          : { id: e.id, title: e.title, status: e.status, result: e.result, detail: e.status === "error" ? e.detail.map((c) => TOOL_ERRORS[c] ?? TOOL_ERRORS.upstream_error) : e.detail }
      set((m) => ({ ...m, status: "working", steps: m.steps.some((x) => x.id === e.id) ? m.steps.map((x) => (x.id === e.id ? step : x)) : [...m.steps, step] }))
      const p = e.status === "ok" ? e.data?.portfolio : undefined
      const address = contextAddress(sessionId)
      if (p && (address || onDemo)) {
        const a = analyse(p, Date.now(), undefined, loadPermissions())
        updateSession(sessionId, (x) => ({ ...x, target: onDemo ? { kind: "demo" } : { kind: "address", address: address! }, snapshot: a.snapshot }))
      }
    } else if (e.type === "intent") {
      after.push(() => {
        updateSession(sessionId, (x) => (x.snapshot ? { ...x, snapshot: { ...x.snapshot, focus: e.underlying } } : x))
        stateFix(sessionId, e.notionalUsd ?? undefined, true)
      })
    } else if (e.type === "calculator") {
      after.push(() => void say(sessionId, { kind: "calculator", underlying: e.underlying, side: e.side, sizeUsd: e.sizeUsd, marketId: e.marketId }))
    } else if (e.type === "answer") {
      set((m) => ({ ...m, status: "done", answer: e.text, model: e.model }))
    } else if (e.type === "error") {
      set((m) => ({ ...m, status: "error", error: e.error === "token_cap" ? "This chat has used its allowance. Start a new chat to keep going." : "The agent could not answer just now. Try again in a moment." }))
    }
  }
  let chain = Promise.resolve()
  const outcome = await streamChat(
    { sessionId, turns: turnsOf(sessionId), context: { address: onDemo ? null : contextAddress(sessionId), attachments: all, rules: loadPermissions() ?? DEFAULT_PERMISSIONS, ...(onDemo ? { demo: true } : {}) } },
    (e) => {
      chain = chain.then(() => show(e))
    },
  )
  if (outcome === "fallback") {
    updateSession(sessionId, (x) => ({ ...x, messages: x.messages.filter((m) => m.id !== id) }))
    return false
  }
  if (outcome === "rate_limited" || outcome === "token_cap") {
    await wait(Math.max(0, THINK_MS - (Date.now() - started)))
    set((m) => ({
      ...m,
      status: "error",
      error: outcome === "token_cap" ? "This chat has used its allowance. Start a new chat to keep going." : "Too many messages at once. Try again in a minute.",
    }))
    return true
  }
  await chain
  set((m) => (m.status === "done" || m.status === "error" ? m : { ...m, status: "done", answer: m.answer ?? "" }))
  for (const f of after) f()
  return true
}
