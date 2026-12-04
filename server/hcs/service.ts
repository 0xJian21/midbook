import { AuditError, serializeAuditEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import type { AuditResponse, HcsClient } from "../../src/lib/audit/client.ts"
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
  | { ok: true; topicId: string; sequenceNumber: number; consensusTimestamp: string | null }
  | { ok: false; error: PostError }

export type AuditService = {
  list(): Promise<AuditResponse>
  post(event: AuditEvent): Promise<PostResult>
}

// A per-process convenience against runaway loops, not a fee guard: it resets on restart.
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

      let message: string
      try {
        message = serializeAuditEvent(event, deps.now())
      } catch (e) {
        if (e instanceof AuditError) {
          return { ok: false, error: e.code === "too_large" ? "message_too_large" : "invalid_event" }
        }
        throw e
      }

      if (posts >= maxPosts) return { ok: false, error: "post_cap_reached" }
      posts++
      try {
        const r = await deps.client.submitMessage(topicId, message)
        return { ok: true, topicId, ...r }
      } catch (e) {
        return { ok: false, error: e instanceof HcsConfigError ? "not_configured" : "hcs_submit_failed" }
      }
    },
  }
}
