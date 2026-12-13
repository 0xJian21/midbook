import { AuditError, serializeAuditEvent, validateEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import type { AuditListItem, AuditResponse } from "../../src/lib/audit/client.ts"
import { isRecordableDraftEvent } from "../../src/lib/audit/draftEvents.ts"

// Fixed error set: nothing from env or a thrown error ever reaches a caller.
export type PostError = "invalid_event" | "message_too_large" | "post_cap_reached"

export type PostResult =
  | {
      ok: true
      sequenceNumber: number
      ts: string
      event: AuditEvent
      // Set when this eventId was already recorded: nothing was added and the cap was not used.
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

// A per-process convenience against runaway loops: it resets on restart.
const DEFAULT_MAX_POSTS = 25

export function createAuditService(deps: { now: () => Date; maxPosts?: number }): AuditService {
  const maxPosts = deps.maxPosts ?? DEFAULT_MAX_POSTS
  const items: AuditListItem[] = []
  const seen = new Map<string, Extract<PostResult, { ok: true }>>()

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
      const earlier = key === null ? undefined : seen.get(key)
      if (earlier) return { ...earlier, duplicate: true }

      if (items.length >= maxPosts) return { ok: false, error: "post_cap_reached" }
      const ts = now.toISOString()
      const sequenceNumber = items.length + 1
      items.push({ sequenceNumber, envelope: { v: 1, ts, event: valid } })
      const result = { ok: true, sequenceNumber, ts, event: valid } as const
      if (key !== null) seen.set(key, result)
      return result
    },

    async recorded(eventId) {
      return seen.get(eventId)?.event ?? null
    },
  }
}
