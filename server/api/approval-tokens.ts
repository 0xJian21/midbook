// Server-held, single-use approval tokens for POST /api/audit kind "approved".
// A token is issued when this server records a `drafted` event M6 allows, and is bound to that
// intent's base id and exact fields. It stops a blind forged approval and the approval of an intent
// never stated through this server. It does not prove a human: a script running in the same page
// can still read it and click through. Held in memory only, never logged, posted or put in an error.
// A token past its TTL is not lost: the holder renews it by re-posting the drafted event with it.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import type { DraftAuditEvent } from "../../src/lib/audit/draftEvents.ts"

export const TOKEN_TTL_MS = 10 * 60_000
export const MAX_TOKENS = 500

export type TokenCheck = "ok" | "approval_token_required" | "approval_token_invalid"

type Entry = { digest: Buffer; fields: string; expires: number }

// The intent id without its kind suffix: drafted, approved and rejected share it.
const baseId = (e: DraftAuditEvent) => e.eventId.slice(0, e.eventId.lastIndexOf(":"))
const fieldsOf = (e: DraftAuditEvent) => JSON.stringify([e.underlying, e.market, e.side, e.notionalUsd, e.scope])
const digest = (token: string) => createHash("sha256").update(token).digest()

export function createApprovalTokens(now: () => number = Date.now) {
  const entries = new Map<string, Entry>()
  // Intents rejected here: no token is issued for them afterwards. Bounded like the token map.
  const rejected = new Set<string>()

  // The entry this token was issued for, expired or not. Expired entries stay (until the cap evicts
  // them) so that their holder can renew them.
  function held(e: DraftAuditEvent, token: string): Entry | undefined {
    const entry = entries.get(baseId(e))
    // Always compare a digest, so the check takes the same time whether or not an intent is held.
    const same = timingSafeEqual(digest(token), entry?.digest ?? Buffer.alloc(32))
    return entry && same && entry.fields === fieldsOf(e) ? entry : undefined
  }

  return {
    // Returns the token, to be sent in that one response and nowhere else.
    issue(e: DraftAuditEvent): string | undefined {
      const id = baseId(e)
      if (rejected.has(id)) return undefined
      entries.delete(id)
      if (entries.size >= MAX_TOKENS) entries.delete(entries.keys().next().value!)
      const token = randomBytes(32).toString("hex")
      entries.set(id, { digest: digest(token), fields: fieldsOf(e), expires: now() + TOKEN_TTL_MS })
      return token
    },

    check(e: DraftAuditEvent, token: string | undefined): TokenCheck {
      if (!token) return "approval_token_required"
      const entry = held(e, token)
      return entry && entry.expires > now() ? "ok" : "approval_token_invalid"
    },

    // A fresh token for an intent whose current token (live or expired) the caller presents, so an
    // expired token does not strand the intent. The old token stops working.
    renew(e: DraftAuditEvent, token: string): string | undefined {
      return held(e, token) ? this.issue(e) : undefined
    },

    // Used by an approval that was recorded, and by any rejection.
    consume(e: DraftAuditEvent) {
      entries.delete(baseId(e))
    },

    // A rejection ends the intent for good, even when it arrives before the drafted post.
    reject(e: DraftAuditEvent) {
      const id = baseId(e)
      entries.delete(id)
      if (rejected.size >= MAX_TOKENS) rejected.delete(rejected.values().next().value!)
      rejected.add(id)
    },
  }
}

export type ApprovalTokens = ReturnType<typeof createApprovalTokens>
