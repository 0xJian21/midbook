// Hedera receipts: the SHA-256 of each recorded message, kept in this browser by intent (or session) id. Verify
// fetches the message from the public testnet mirror node and checks that its hash equals the local record's.
import { sortKeys, type AuditEnvelope } from "./audit"
import type { AuditListItem } from "./client"

export const RECEIPTS_KEY = "midbook.receipts.v1"
const MIRROR = "https://testnet.mirrornode.hedera.com"
const MAX_IDS = 200

export type ReceiptKind = "drafted" | "approved" | "rejected" | "denied" | "executed" | "ledger"
export type Receipt = { kind: ReceiptKind; seq: number; hash: string }

// The exact text the server posts for an envelope (serializeAuditEvent): sorted keys, v and ts beside the event.
export const recordText = (e: AuditEnvelope) => JSON.stringify(sortKeys({ v: e.v, ts: e.ts, ...e.event }))

export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("")
}

type Store = Record<string, Receipt[]>
const isReceipt = (r: unknown): r is Receipt => {
  const x = r as Receipt
  return typeof x?.kind === "string" && Number.isSafeInteger(x.seq) && x.seq > 0 && typeof x.hash === "string" && /^[0-9a-f]{64}$/.test(x.hash)
}
function load(): Store {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(RECEIPTS_KEY) ?? "{}")
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {}
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.filter(isReceipt) : []]))
  } catch {
    return {}
  }
}

let store: Store | null = null
const listeners = new Set<() => void>()
export const subscribeReceipts = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const EMPTY: Receipt[] = []
export const getReceipts = (id: string): Receipt[] => (store ??= load())[id] ?? EMPTY

// The intent (or session) a recorded event belongs to, and what kind of record it is.
export function receiptOf(item: AuditListItem): { id: string; kind: ReceiptKind } | null {
  const e = item.envelope.event
  if (e.type === "draft_event") return { id: e.eventId.slice(0, e.eventId.lastIndexOf(":")), kind: e.kind }
  if (e.type === "executed") return { id: e.intentId, kind: "executed" }
  if (e.type === "session_ledger") return { id: e.sessionId, kind: "ledger" }
  return null
}

export async function saveReceipt(item: AuditListItem): Promise<void> {
  const of = receiptOf(item)
  if (!of) return
  const r: Receipt = { kind: of.kind, seq: item.sequenceNumber, hash: await sha256Hex(recordText(item.envelope)) }
  const s = { ...(store ??= load()) }
  s[of.id] = [...(s[of.id] ?? []).filter((x) => x.seq !== r.seq), r]
  const ids = Object.keys(s)
  for (const old of ids.slice(0, Math.max(0, ids.length - MAX_IDS))) delete s[old]
  store = s
  try {
    localStorage.setItem(RECEIPTS_KEY, JSON.stringify(s))
  } catch {
    // Storage full or blocked: the receipt still shows for this page.
  }
  listeners.forEach((l) => l())
}

export type Verdict = { ok: true; hash: string; consensusTimestamp: string } | { ok: false; reason: "mismatch" | "not_found" | "unreachable" }

// The mirror node's copy of one message is untrusted input: only its bytes are hashed.
export async function verifyReceipt(topicId: string, r: Receipt, doFetch: typeof fetch = fetch): Promise<Verdict> {
  let res: Response
  try {
    res = await doFetch(`${MIRROR}/api/v1/topics/${encodeURIComponent(topicId)}/messages/${r.seq}`, { signal: AbortSignal.timeout(8000) })
  } catch {
    return { ok: false, reason: "unreachable" }
  }
  if (res.status === 404) return { ok: false, reason: "not_found" }
  if (!res.ok) return { ok: false, reason: "unreachable" }
  const body = (await res.json().catch(() => null)) as { message?: unknown; consensus_timestamp?: unknown } | null
  if (typeof body?.message !== "string" || typeof body.consensus_timestamp !== "string") return { ok: false, reason: "unreachable" }
  const bytes = Uint8Array.from(atob(body.message), (c) => c.charCodeAt(0))
  const hash = await sha256Hex(new TextDecoder().decode(bytes))
  return hash === r.hash ? { ok: true, hash, consensusTimestamp: body.consensus_timestamp } : { ok: false, reason: "mismatch" }
}

// This server's audit topic, read once per page from GET /api/audit; null when it has none.
let topicRequest: Promise<string | null> | null = null
export function auditTopic(): Promise<string | null> {
  topicRequest ??= fetch("/api/audit")
    .then((r) => (r.ok ? (r.json() as Promise<{ configured?: boolean; topicId?: string | null }>) : null))
    .then((d) => (d?.configured && typeof d.topicId === "string" ? d.topicId : null))
    .catch(() => null)
  return topicRequest
}
