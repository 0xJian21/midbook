import { AuditError, serializeAuditEvent, validateEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import type { AuditResponse, HcsClient } from "../../src/lib/audit/client.ts"
import { isRecordableDraftEvent } from "../../src/lib/audit/draftEvents.ts"
import { HcsConfigError } from "./config.ts"
import { fetchTopicMessages } from "./mirror.ts"

// Fixed error set: nothing from the SDK or env ever reaches a caller.
export type PostError =
  | "not_configured"
  | "invalid_event"
  | "message_too_large"
  | "post_cap_reached"
  | "hcs_submit_failed"

export type PostResult =
  | {
      ok: true
      topicId: string
      sequenceNumber: number
      consensusTimestamp: string | null
      ts: string
      event: AuditEvent
      // Set when this eventId was already posted: nothing was submitted and the cap was not used.
      duplicate?: true
    }
  | { ok: false; error: PostError }

export type AuditService = {
  list(): Promise<AuditResponse>
  post(event: AuditEvent): Promise<PostResult>
  // The draft event this process posted under eventId, once its submit succeeded; null otherwise.
  // M7 checks an approval against it. Forgotten on restart, so a restart needs a fresh approval.
  recorded(eventId: string): Promise<AuditEvent | null>
}

// A per-process convenience against runaway loops, not a fee guard: it resets on restart. The cap
// counts submit attempts, failed ones included: the client never auto-retries, so a failing loop
// is exactly what it should stop.
const DEFAULT_MAX_POSTS = 25

export function createAuditService(deps: {
  client: HcsClient
  fetch: typeof globalThis.fetch
  getTopicId: () => string | null
  now: () => Date
  maxPosts?: number
}): AuditService {
  const maxPosts = deps.maxPosts ?? DEFAULT_MAX_POSTS
  let posts = 0
  const seen = new Map<string, Promise<PostResult>>()

  async function submitOnce(topicId: string, message: string, now: Date, event: AuditEvent): Promise<PostResult> {
    try {
      const r = await deps.client.submitMessage(topicId, message)
      return { ok: true, topicId, ...r, ts: now.toISOString(), event }
    } catch (e) {
      return { ok: false, error: e instanceof HcsConfigError ? "not_configured" : "hcs_submit_failed" }
    }
  }

  return {
    async list() {
      const topicId = deps.getTopicId()
      if (topicId === null) return { configured: false, network: "testnet", topicId: null, events: [] }
      const events = await fetchTopicMessages(topicId, { fetch: deps.fetch })
      return { configured: true, network: "testnet", topicId, events }
    },

    async post(event) {
      const topicId = deps.getTopicId()
      if (topicId === null) return { ok: false, error: "not_configured" }

      const now = deps.now()
      let message: string
      let valid: AuditEvent
      try {
        valid = validateEvent(event)
        message = serializeAuditEvent(valid, now)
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

      // Draft events are posted once per eventId, and a session's ledger once per trail (per process). Concurrent
      // callers share one submit.
      const key =
        valid.type === "draft_event" ? valid.eventId : valid.type === "session_ledger" ? `ledger:${valid.sessionId}:${valid.trailHash}` : null
      const earlier = key === null ? undefined : seen.get(key)
      if (earlier) {
        const r = await earlier
        return r.ok ? { ...r, duplicate: true } : r
      }

      if (posts >= maxPosts) return { ok: false, error: "post_cap_reached" }
      posts++
      const submit = submitOnce(topicId, message, now, valid)
      if (key !== null) {
        seen.set(key, submit)
        void submit.then((r) => {
          if (!r.ok) seen.delete(key)
        })
      }
      return submit
    },

    async recorded(eventId) {
      const r = await seen.get(eventId)
      return r?.ok ? r.event : null
    },
  }
}
