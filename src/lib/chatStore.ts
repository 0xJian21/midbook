// Chat sessions live in localStorage, newest first. They hold what is needed to re-render a chat
// (public Hyperliquid data, tool-card results, explanations, intents and execute results), never
// a key or an approval token: those stay in memory (see audit/postEvent). Reads are validated
// loosely: anything that does not look like a session is dropped, never thrown on.
import type { Draft } from "./draft"
import type { ExecuteResult } from "./execute"
import type { Explanation } from "./explain"
import type { HedgeGroup } from "./hedge"
import type { Suggestion } from "./signals/suggest"
import { cleanSources } from "./signals/attach"
import { parseMarket } from "./signals/polymarket"
import type { AttachedSource } from "./signals/types"
import type { ChatAttachment } from "./chatClient"

import { CHATS_KEY, chatsKeyFor, readWalletSession } from "./walletSession"

export { CHATS_KEY }
export const MAX_SESSIONS = 50
const TITLE_MAX = 48

export type ChatTarget = { kind: "address"; address: string } | { kind: "demo" }

export type ToolStatus = "ok" | "warn" | "error"
export type ToolStep = { id: string; title: string; result: string; detail: string[]; status: ToolStatus }

export type Risk = "healthy" | "drifting" | "breached"
export type Headline = { hedgedPct: number | null; exposedUsd: number; groups: number; risk: Risk }

export type ExplainBlock =
  | { status: "loading" }
  | { status: "done"; explanation: Explanation; model?: string; unreachable: boolean }

type Base = { id: string; at: number }
export type UserMessage = Base & { role: "user"; text: string; attachments?: ChatAttachment[] }
export type TextMessage = Base & { role: "agent"; kind: "text"; text: string; tone?: "info" | "alert"; action?: "fix" | "prediction" }
export type CheckMessage = Base & {
  role: "agent"
  kind: "check"
  target: ChatTarget
  status: "running" | "done" | "error"
  steps: ToolStep[]
  headline?: Headline
  error?: string
}
export type ExplainMessage = Base & {
  role: "agent"
  kind: "explain"
  underlying: string
  source: "demo" | "live"
  state: ExplainBlock
  // The attached news sources sent with this explanation (the ones that mention the underlying).
  sources?: AttachedSource[]
}
export type PlanMessage = Base & {
  role: "agent"
  kind: "plan"
  source: "demo" | "live"
  draft: Draft
  // The group the intent fixes, as read when it was stated: the right panel's before and after.
  group: HedgeGroup
  exec?: ExecuteResult
  auditSeq?: number
  // The news sources the "why" cited when the intent was decided. A drafted intent cites the session's current ones.
  cited?: AttachedSource[]
}
// Polymarket trends matched to the read (Track 4): one tool step plus preview-only suggestions.
export type TrendsMessage = Base & {
  role: "agent"
  kind: "trends"
  source: "demo" | "live"
  status: "running" | "done" | "error"
  step?: ToolStep
  suggestions: Suggestion[]
  // Why there is no suggestion although markets came back.
  note?: string
  error?: string
}
// One agent turn answered by the model (v4): tool cards as they run, then the answer once everything has loaded.
export type AgentStep = { id: string; title: string; status: "running" | "ok" | "error"; result?: string; detail?: string[] }
export type AgentTurnMessage = Base & {
  role: "agent"
  kind: "agent"
  status: "thinking" | "working" | "done" | "error"
  steps: AgentStep[]
  answer?: string
  model?: string
  error?: string
}
// The perp + prediction-market hedge calculator, inline in the chat (v4), opened with these starting values.
export type CalculatorMessage = Base & { role: "agent"; kind: "calculator"; underlying: string; side: "long" | "short"; sizeUsd: number; marketId: string | null }
export type AgentMessage = TextMessage | CheckMessage | ExplainMessage | PlanMessage | TrendsMessage | AgentTurnMessage | CalculatorMessage
export type ChatMessage = UserMessage | AgentMessage

// The last read, kept so "explain" and "fix it" work after a reload without a new fetch.
export type Snapshot = {
  groups: HedgeGroup[]
  account: { accountValue: string; totalMarginUsed: string }
  focus: string | null
}

export type Session = {
  id: string
  title: string
  // True once the user renamed it: the title is then never derived again.
  renamed?: boolean
  createdAt: number
  updatedAt: number
  target?: ChatTarget
  snapshot?: Snapshot
  // News sources the user pinned to this chat (Track 3). Untrusted third-party text.
  sources?: AttachedSource[]
  messages: ChatMessage[]
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const isText = (x: unknown): x is string => typeof x === "string"
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x)

function isMessage(x: unknown): x is ChatMessage {
  if (!isRecord(x) || !isText(x.id) || !isNum(x.at)) return false
  if (x.role === "user") return isText(x.text)
  if (x.role !== "agent") return false
  if (x.kind === "text") return isText(x.text)
  if (x.kind === "check") return Array.isArray(x.steps) && isRecord(x.target)
  if (x.kind === "explain") return isText(x.underlying) && isRecord(x.state)
  if (x.kind === "plan") return isRecord(x.draft) && isRecord(x.group)
  // Market links render as hrefs, so a stored one passes the same check as a fresh reply.
  if (x.kind === "trends") return Array.isArray(x.suggestions) && x.suggestions.every((s) => isRecord(s) && parseMarket(s.market) !== null) && isText(x.status)
  if (x.kind === "agent") return Array.isArray(x.steps) && isText(x.status)
  if (x.kind === "calculator") return isText(x.underlying) && (x.side === "long" || x.side === "short") && isNum(x.sizeUsd)
  return false
}

function isSession(x: unknown): x is Session {
  return (
    isRecord(x) &&
    isText(x.id) &&
    isText(x.title) &&
    isNum(x.createdAt) &&
    isNum(x.updatedAt) &&
    Array.isArray(x.messages) &&
    x.messages.every(isMessage)
  )
}

// A check or explain that was still running when the page closed cannot finish any more.
function settle(s: Session): Session {
  if (!s.messages.some((m) => m.role === "agent" && ((m.kind === "check" || m.kind === "explain" || m.kind === "trends") ? isRunning(m) : m.kind === "agent" && (m.status === "thinking" || m.status === "working")))) return s
  return {
    ...s,
    messages: s.messages.map((m) => {
      if (m.role !== "agent") return m
      if (m.kind === "check" && m.status === "running") return { ...m, status: "error", error: "Interrupted by a page reload. Ask again to re-run the checks." }
      if (m.kind === "explain" && m.state.status === "loading") return { ...m, state: { status: "done", explanation: interrupted, unreachable: true } }
      if (m.kind === "agent" && (m.status === "thinking" || m.status === "working")) return { ...m, status: "error", error: "Interrupted by a page reload. Ask again." }
      if (m.kind === "trends" && m.status === "running") return { ...m, status: "error", error: "Interrupted by a page reload. Ask for Polymarket trends again." }
      return m
    }),
  }
}

const interrupted: Explanation = {
  whatsOff: "The explanation was interrupted by a page reload.",
  whyItMatters: "Ask me to explain again to rebuild it.",
  safeToIgnore: "",
  source: "template",
}

// Stored sources are re-checked on every read: only well-formed ones on the outlet allowlist are kept.
function cleanStoredSources(s: Session): Session {
  const has = (x: object) => "sources" in x || "cited" in x
  if (!has(s) && !s.messages.some(has)) return s
  return {
    ...s,
    ...(s.sources === undefined ? {} : { sources: cleanSources(s.sources) }),
    messages: s.messages.map((m) => {
      if (m.role === "agent" && m.kind === "explain" && m.sources !== undefined) return { ...m, sources: cleanSources(m.sources) }
      if (m.role === "agent" && m.kind === "plan" && m.cited !== undefined) return { ...m, cited: cleanSources(m.cited) }
      return m
    }),
  }
}

const isRunning = (m: CheckMessage | ExplainMessage | TrendsMessage) =>
  m.kind === "explain" ? m.state.status === "loading" : m.status === "running"

export function parseSessions(raw: string | null): Session[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]")
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isSession).map(settle).map(cleanStoredSources).sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    // Corrupt JSON: start empty.
    return []
  }
}

// The sidebar title: the address for an address check, "Demo portfolio" for the demo, else the first words.
export function titleFor(text: string): string {
  const t = text.trim().replace(/\s+/g, " ")
  const address = t.match(/0x[0-9a-fA-F]{40}/)?.[0]
  if (address) return "Wallet check"
  if (/\bdemo\b/i.test(t)) return "Demo portfolio"
  if (t.length <= TITLE_MAX) return t || "New chat"
  return t.slice(0, TITLE_MAX - 1).trimEnd() + "…"
}

export function newId(): string {
  const [a, b] = crypto.getRandomValues(new Uint32Array(2))
  return a.toString(36) + b.toString(36)
}

export function createSession(now: number, id = newId()): Session {
  return { id, title: "New chat", createdAt: now, updatedAt: now, messages: [] }
}

export function addMessage(s: Session, m: ChatMessage, now: number): Session {
  const firstUser = m.role === "user" && !s.messages.some((x) => x.role === "user")
  const title = firstUser && !s.renamed ? titleFor(m.text) : s.title
  return { ...s, title, updatedAt: now, messages: [...s.messages, m] }
}

export function patchMessage<M extends ChatMessage>(s: Session, id: string, patch: (m: M) => M, now: number): Session {
  return { ...s, updatedAt: now, messages: s.messages.map((m) => (m.id === id ? patch(m as M) : m)) }
}

export function renameSession(list: Session[], id: string, title: string): Session[] {
  const t = title.trim().replace(/\s+/g, " ").slice(0, 80)
  if (!t) return list
  return list.map((s) => (s.id === id ? { ...s, title: t, renamed: true } : s))
}

export const deleteSession = (list: Session[], id: string) => list.filter((s) => s.id !== id)

// Puts the session first (it was just touched) and caps the list.
export const upsertSession = (list: Session[], s: Session) => [s, ...list.filter((x) => x.id !== s.id)].slice(0, MAX_SESSIONS)

// ---- The shared store (useSyncExternalStore). Loaded on first use, written on every change. ----

// Chats belong to the signed-in wallet (their own storage key) or, with no wallet, to demo mode.
let sessions: Session[] | null = null
let key = CHATS_KEY
const listeners = new Set<() => void>()

function write(next: Session[]) {
  sessions = next
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the chat still works this session, it just will not survive a reload.
  }
  listeners.forEach((l) => l())
}

export function getSessions(): Session[] {
  if (sessions === null) {
    const w = readWalletSession()
    key = chatsKeyFor(w?.address ?? null, w?.userId)
    let raw: string | null = null
    try {
      raw = localStorage.getItem(key)
    } catch {
      // Blocked storage reads as empty.
    }
    sessions = parseSessions(raw)
  }
  return sessions
}

export const subscribeSessions = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const findSession = (id: string) => getSessions().find((s) => s.id === id)

export function saveSession(s: Session) {
  write(upsertSession(getSessions(), s))
}

// Applies a change to a stored session. A session deleted meanwhile stays deleted.
export function updateSession(id: string, change: (s: Session) => Session) {
  const s = findSession(id)
  if (s) saveSession(change(s))
}

export const renameStored = (id: string, title: string) => write(renameSession(getSessions(), id, title))
export const deleteStored = (id: string) => write(deleteSession(getSessions(), id))
export const clearStored = () => write([])

// The wallet changed: load the chats saved for the new one.
export function reloadSessions() {
  sessions = null
  listeners.forEach((l) => l())
}

// Tests only: forget the loaded list so the next read comes from storage again.
export const resetForTests = () => {
  sessions = null
}
