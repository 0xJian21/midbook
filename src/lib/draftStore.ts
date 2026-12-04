// Decided drafts live in localStorage, per address (or "demo"). Reads are validated:
// anything that does not look like a draft is ignored, never thrown on. No backend.
import type { Draft } from "./draft"

export const DRAFTS_KEY = "midbook.drafts.v1"

type Scoped = Record<string, Record<string, unknown>>

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const isText = (x: unknown): x is string => typeof x === "string"
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x)

function isDecision(x: unknown): boolean {
  if (!isRecord(x)) return false
  if (x.kind === "allow") return isText(x.rule)
  return x.kind === "deny" && isText(x.reason) && isText(x.message)
}

// Only decided drafts are stored, so only approved and rejected are accepted back.
function isStoredDraft(x: unknown): x is Draft {
  return (
    isRecord(x) &&
    isText(x.id) &&
    isText(x.underlying) &&
    isText(x.market) &&
    (x.side === "sell" || x.side === "buy") &&
    (x.status === "approved" || x.status === "rejected") &&
    isNum(x.size) &&
    isNum(x.notionalUsd) &&
    isNum(x.driftBefore) &&
    isNum(x.driftAfter) &&
    isNum(x.createdAt) &&
    (x.decidedAt === undefined || isNum(x.decidedAt)) &&
    isDecision(x.decision) &&
    // A denied draft can never have been approved.
    !(x.status === "approved" && isRecord(x.decision) && x.decision.kind === "deny")
  )
}

function readAll(): Scoped {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? "{}")
    return isRecord(parsed) ? (parsed as Scoped) : {}
  } catch {
    // Unreadable storage or corrupt JSON: start empty.
    return {}
  }
}

export function loadDrafts(scope: string): Record<string, Draft> {
  const mine = readAll()[scope]
  if (!isRecord(mine)) return {}
  const out: Record<string, Draft> = {}
  for (const [underlying, d] of Object.entries(mine)) {
    if (isStoredDraft(d) && d.underlying === underlying) out[underlying] = d
  }
  return out
}

export function saveDrafts(scope: string, drafts: Record<string, Draft>): void {
  const decided = Object.fromEntries(Object.entries(drafts).filter(([, d]) => d.status !== "drafted"))
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify({ ...readAll(), [scope]: decided }))
  } catch {
    // Storage full or blocked: the decision still shows this session, it just will not survive a reload.
  }
}
