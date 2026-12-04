// Browser side of the audit post path: fetch only, no SDK, no keys. Posting happens on the server.
// Call postDraftEvent only from a user-event callback, never from render or a mount effect.
import type { DraftEvent } from "../draft"
import { SHORT_RE, validateEvent } from "./audit"
import type { AuditListItem } from "./client"
import { toDraftAuditEvent } from "./draftEvents"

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
  setState({ items: [item, ...state.items], failed: false })
}

const inFlight = new Set<string>()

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

export async function postDraftEvent(e: DraftEvent, scope: "demo" | "live"): Promise<void> {
  const event = toDraftAuditEvent(e, scope)
  const id = event.eventId
  if (inFlight.has(id) || loadPostedIds().includes(id)) return
  inFlight.add(id)
  try {
    const res = await fetch("/api/audit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    })
    const item = res.ok ? toItem(await res.json()) : null
    if (!item) return setState({ ...state, failed: true })
    savePostedId(id)
    const items = state.items.some((i) => i.sequenceNumber === item.sequenceNumber) ? state.items : [item, ...state.items]
    setState({ items, failed: false })
  } catch {
    // Network error or a malformed reply: leave the id unposted so a later genuine event may retry.
    setState({ ...state, failed: true })
  } finally {
    inFlight.delete(id)
  }
}
