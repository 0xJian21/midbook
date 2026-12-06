// Browser side of the audit post path: fetch only, no SDK, no keys. Posting happens on the server.
// Call postDraftEvent only from a user-event callback, never from render or a mount effect.
import type { DraftEvent } from "../draft"
import { SHORT_RE, validateEvent, type AuditEvent } from "./audit"
import type { AuditListItem } from "./client"
import { toDraftAuditEvent, type DraftAuditEvent } from "./draftEvents"
import { saveReceipt } from "./receipt"

export const POSTED_KEY = "midbook.audit.posted.v1"
export const MAX_POSTED_IDS = 200

// Ids that got a success response. Corrupt or foreign storage counts as empty.
export function loadPostedIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(POSTED_KEY) ?? "[]")
    if (!Array.isArray(parsed)) return []
    return parsed.filter((x): x is string => typeof x === "string" && SHORT_RE.test(x)).slice(-MAX_POSTED_IDS)
  } catch {
    return []
  }
}

function savePostedId(id: string): void {
  const ids = loadPostedIds().filter((x) => x !== id)
  ids.push(id)
  try {
    localStorage.setItem(POSTED_KEY, JSON.stringify(ids.slice(-MAX_POSTED_IDS)))
  } catch {
    // Storage full or blocked: the in-memory guard and the server dedupe still apply.
  }
}

// Shared by postDraftEvent and the audit panel (useSyncExternalStore).
export type PostedState = { items: readonly AuditListItem[]; failed: boolean }
let state: PostedState = { items: [], failed: false }
const listeners = new Set<() => void>()

function setState(next: PostedState) {
  state = next
  listeners.forEach((l) => l())
}

export const subscribePosted = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const getPosted = () => state

// An audit row the server posted for this page (the M7 executed event).
export function addPostedItem(item: AuditListItem): void {
  if (state.items.some((i) => i.sequenceNumber === item.sequenceNumber)) return
  void saveReceipt(item)
  setState({ items: [item, ...state.items], failed: false })
}

const inFlight = new Set<string>()

// Approval tokens the server returned with a recorded drafted intent, by intent id. In memory only,
// never in storage: after a reload the intent must be stated again. A token only stops a blind
// forged approval; a script running in this page could still read it and click through.
const approvalTokens = new Map<string, string>()

// The session keys Settings lists: one per held approval token, with the intent it is scoped to. The token itself
// never leaves this module.
export type SessionKey = { id: string; draft: DraftEvent["draft"]; scope: "demo" | "live"; issuedAt: number; expiresAt: number }
const SESSION_TTL_MS = 10 * 60_000
let sessionKeys: readonly SessionKey[] = []
const keyListeners = new Set<() => void>()
function holdToken(id: string, token: string | undefined, key?: Omit<SessionKey, "issuedAt" | "expiresAt">) {
  const kept = sessionKeys.filter((k) => k.id !== id)
  if (token === undefined) approvalTokens.delete(id)
  else approvalTokens.set(id, token)
  const old = sessionKeys.find((k) => k.id === id)
  const base = key ?? old
  const now = Date.now()
  sessionKeys = token !== undefined && base ? [{ ...base, issuedAt: now, expiresAt: now + SESSION_TTL_MS }, ...kept] : kept
  keyListeners.forEach((l) => l())
}
export const getSessionKeys = () => sessionKeys
export const subscribeSessionKeys = (l: () => void) => {
  keyListeners.add(l)
  return () => void keyListeners.delete(l)
}
// Revoke: the intent is rejected on the server, which ends its token for good, and the token is dropped here.
export async function revokeSessionKey(id: string): Promise<void> {
  const k = sessionKeys.find((x) => x.id === id)
  if (!k) return
  holdToken(id, undefined)
  await postDraftEvent({ type: "rejected", draft: { ...k.draft, status: "rejected", decidedAt: Date.now() } }, k.scope)
}

// True when a drafted intent cannot be approved any more: its token never arrived or was lost.
export const approvalLost = (draftId: string) => !approvalTokens.has(draftId) && !inFlight.has(`${draftId}:drafted`)

// True when the server recorded this intent's approval. Execute is refused without it.
export const approvalRecorded = (draftId: string) => loadPostedIds().includes(`${draftId}:approved`)

function toItem(body: unknown): AuditListItem | null {
  if (typeof body !== "object" || body === null) return null
  const b = body as Record<string, unknown>
  if (b.ok !== true || typeof b.sequenceNumber !== "number" || typeof b.ts !== "string") return null
  if (b.consensusTimestamp !== null && typeof b.consensusTimestamp !== "string") return null
  return {
    sequenceNumber: b.sequenceNumber,
    consensusTimestamp: b.consensusTimestamp,
    envelope: { v: 1, ts: b.ts, event: validateEvent(b.event) },
  }
}

const send = (event: DraftAuditEvent, token: string | undefined) =>
  fetch("/api/audit", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-midbook-approval": token } : {}) },
    body: JSON.stringify(event),
  })

export async function postDraftEvent(e: DraftEvent, scope: "demo" | "live"): Promise<void> {
  const event = toDraftAuditEvent(e, scope)
  const id = event.eventId
  const base = id.slice(0, id.lastIndexOf(":"))
  if (inFlight.has(id) || loadPostedIds().includes(id)) return
  inFlight.add(id)
  try {
    // The token goes in a header on the approve click only, never in the event body.
    const token = event.kind === "approved" ? approvalTokens.get(base) : undefined
    let res = await send(event, token)
    // Refused with a token held: it may be past its 10-minute TTL. Re-posting the drafted event with
    // it renews it (nothing new reaches HCS), then the approval is tried once more.
    if (res.status === 403 && token) {
      const renewal = await send(toDraftAuditEvent({ type: "drafted", draft: e.draft }, scope), token)
      const fresh = renewal.ok ? ((await renewal.json()) as { approvalToken?: unknown }).approvalToken : undefined
      if (typeof fresh === "string") {
        holdToken(base, fresh)
        res = await send(event, fresh)
      }
    }
    const reply: unknown = res.ok ? await res.json() : null
    const item = toItem(reply)
    if (!item) return setState({ ...state, failed: true })
    if (event.kind === "approved" || event.kind === "rejected") holdToken(base, undefined)
    const issued = (reply as { approvalToken?: unknown }).approvalToken
    if (event.kind === "drafted" && typeof issued === "string") holdToken(base, issued, { id: base, draft: e.draft, scope })
    savePostedId(id)
    void saveReceipt(item)
    const items = state.items.some((i) => i.sequenceNumber === item.sequenceNumber) ? state.items : [item, ...state.items]
    setState({ items, failed: false })
  } catch {
    // Network error or a malformed reply: leave the id unposted so a later genuine event may retry.
    setState({ ...state, failed: true })
  } finally {
    inFlight.delete(id)
  }
}

// Anchors one session's decision trail (Track 6): posts its hash and counts, and keeps the receipt. Returns the row.
export async function postLedger(e: Extract<AuditEvent, { type: "session_ledger" }>): Promise<AuditListItem | null> {
  try {
    const res = await fetch("/api/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(e) })
    const item = toItem(res.ok ? await res.json() : null)
    if (item) addPostedItem(item)
    return item
  } catch {
    return null
  }
}
