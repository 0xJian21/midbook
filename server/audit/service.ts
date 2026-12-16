import { AuditError, serializeAuditEvent, validateEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import type { AuditListItem, AuditResponse } from "../../src/lib/audit/client.ts"
import { isRecordableDraftEvent } from "../../src/lib/audit/draftEvents.ts"

// Fixed error set: nothing from env or a thrown error ever reaches a caller.
export type PostError = "invalid_event" | "message_too_large"

export type PostResult =
  | {
      ok: true
      sequenceNumber: number
      ts: string
      event: AuditEvent
      // Set when this eventId was already recorded: nothing was added and nothing was evicted.
      duplicate?: true
    }
  | { ok: false; error: PostError }

// The audit trail is local: kept in this process's memory, lost on restart.
export type AuditService = {
  list(): Promise<AuditResponse>
  post(event: AuditEvent): Promise<PostResult>
  // The draft event this process recorded under eventId; null otherwise.
  // Execute checks an approval against it. Forgotten on restart, so a restart needs a fresh approval.
  recorded(eventId: string): Promise<AuditEvent | null>
}

// The list keeps the newest DEFAULT_MAX_POSTS events: when full, the oldest is dropped, so posting never wedges.
const DEFAULT_MAX_POSTS = 25
// The dedupe/`recorded` index outlives the list so that an evicted record still counts for execute (an approval)
// and a replayed drafted post is still a duplicate. Ordinary keys are bounded, oldest first: a record older than
// this many distinct keys is forgotten, and execute then needs a fresh approval.
const MAX_SEEN = 1000
// Finality markers (kind "denied" or "rejected") are never evicted: forgetting one would let a refused intent run.
// They live in their own map, generously bounded for memory. A full map seals the service until restart: forgetting
// a finality marker must never let a refused intent run, and a restart already forgets every approval, so sealing is
// the fail-closed choice. Sealed, no new keyed post is recorded and `recorded` answers from pinned markers only, so
// execute finds no approval for any intent.
const MAX_PINNED = 10_000

type Recorded = Extract<PostResult, { ok: true }>

export function createAuditService(deps: { now: () => Date; maxPosts?: number; maxSeen?: number; maxPinned?: number }): AuditService {
  const maxPosts = deps.maxPosts ?? DEFAULT_MAX_POSTS
  const maxSeen = deps.maxSeen ?? MAX_SEEN
  let sequence = 0
  const items: AuditListItem[] = []
  const maxPinned = deps.maxPinned ?? MAX_PINNED
  const seen = new Map<string, Recorded>()
  const pinned = new Map<string, Recorded>()

  return {
    async list() {
      return { configured: true, events: [...items].reverse() }
    },

    async post(event) {
      const now = deps.now()
      let valid: AuditEvent
      try {
        valid = validateEvent(event)
        serializeAuditEvent(valid, now)
      } catch (e) {
        if (e instanceof AuditError) {
          return { ok: false, error: e.code === "too_large" ? "message_too_large" : "invalid_event" }
        }
        throw e
      }

      // Server-side rule: no approved or rejected record for an intent M6 denied, whatever the caller says.
      if (valid.type === "draft_event" && !isRecordableDraftEvent(valid, now.getTime())) {
        return { ok: false, error: "invalid_event" }
      }

      // Draft events are recorded once per eventId, and a session's ledger once per trail (per process).
      const key =
        valid.type === "draft_event" ? valid.eventId : valid.type === "session_ledger" ? `ledger:${valid.sessionId}:${valid.trailHash}` : null
      const earlier = key === null ? undefined : (pinned.get(key) ?? seen.get(key))
      if (earlier) return { ...earlier, duplicate: true }
      const final = valid.type === "draft_event" && (valid.kind === "denied" || valid.kind === "rejected")
      if (key !== null && pinned.size >= maxPinned) return { ok: false, error: "invalid_event" }

      const ts = now.toISOString()
      const sequenceNumber = ++sequence
      if (items.length >= maxPosts) items.shift()
      items.push({ sequenceNumber, envelope: { v: 1, ts, event: valid } })
      const result = { ok: true, sequenceNumber, ts, event: valid } as const
      if (key !== null && final) {
        pinned.set(key, result)
      } else if (key !== null) {
        if (seen.size >= maxSeen) seen.delete(seen.keys().next().value!)
        seen.set(key, result)
      }
      return result
    },

    async recorded(eventId) {
      const marker = pinned.get(eventId)
      if (marker || pinned.size >= maxPinned) return marker?.event ?? null
      return seen.get(eventId)?.event ?? null
    },
  }
}
