// GET /api/freeze -> { ok, frozen, updatedAt }; POST /api/freeze { frozen: boolean } toggles the M6 freeze that
// /api/execute enforces. Same guards as /api/execute: explain origin allowlist and a per-IP rate limit, then
// same-origin JSON capped at 4 KB, strict body, fixed error codes. A POST with a disallowed origin never reads the
// body; its rate limit runs once the body says which way it flips (see below).
// Freeze and unfreeze count in separate per-IP buckets (freeze: MIDBOOK_FREEZE_WRITE_*, default 30; unfreeze:
// MIDBOOK_UNFREEZE_*, default 10), so a flood of bad-token unfreezes can never throttle an emergency freeze.
// Freezing needs nothing more. Unfreezing also needs the operator token (MIDBOOK_FREEZE_ADMIN_TOKEN, sent as
// X-Midbook-Freeze-Token) because Origin and Host can be forged by a non-browser client (docs/SECURITY_AUDIT.md SA-22).
// With the token unset, unfreezing over HTTP is disabled; the operator unfreezes on the host.
import { createHash, timingSafeEqual } from "node:crypto"
import type { IncomingMessage, ServerResponse } from "node:http"
import { checkOrigin, type RateWindows } from "../explain-guard.ts"
import type { FreezeStore } from "../execute/freeze.ts"
import { adaptNode, fail, guardedJson, sendReply, type AuditRequest, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>

const DEFAULT_FREEZE_LIMIT = 30
const DEFAULT_UNFREEZE_LIMIT = 10
// Separate counters: a flood of reads (every Execute panel reads on mount) must never lock out the freeze itself.
const readWindows: RateWindows = new Map()
const freezeWindows: RateWindows = new Map()
const unfreezeWindows: RateWindows = new Map()

export const resetFreezeGuardForTests = () => {
  readWindows.clear()
  freezeWindows.clear()
  unfreezeWindows.clear()
}

const digest = (v: string) => createHash("sha256").update(v).digest()

// Equal-length digests, so the comparison time does not depend on where or whether the strings differ.
function tokenMatches(sent: string | string[] | undefined, expected: string): boolean {
  if (typeof sent !== "string" || sent === "") return false
  return timingSafeEqual(digest(sent), digest(expected))
}

// Transport-free request logic, so it is testable without a server.
export async function handleFreeze(
  req: AuditRequest,
  store: FreezeStore,
  now: () => number = Date.now,
  adminToken = "",
  // Rate limit for a valid flip, run once the body says which way; a Reply refuses it.
  admit: (frozen: boolean) => Reply | null = () => null,
): Promise<Reply> {
  if (req.method === "GET") return { status: 200, json: { ok: true, ...store.get() } }
  if (req.method !== "POST") return fail(405, "method_not_allowed")
  const g = await guardedJson(req, false, "invalid_request")
  // A malformed body counts against the stricter Unfreeze bucket, never the Freeze one.
  if ("reply" in g) return g.reply.status === 400 ? (admit(false) ?? g.reply) : g.reply
  const b = g.json
  if (typeof b !== "object" || b === null || Array.isArray(b) || Object.keys(b).join() !== "frozen" || typeof (b as { frozen: unknown }).frozen !== "boolean") {
    return admit(false) ?? fail(400, "invalid_request")
  }
  const frozen = (b as { frozen: boolean }).frozen
  const refused = admit(frozen)
  if (refused) return refused
  if (!frozen) {
    if (adminToken === "") return fail(403, "unfreeze_disabled")
    if (!tokenMatches(req.headers?.["x-midbook-freeze-token"], adminToken)) return fail(403, "unauthorized")
  }
  try {
    return { status: 200, json: { ok: true, ...store.set(frozen, now()) } }
  } catch {
    return fail(500, "freeze_unavailable")
  }
}

export async function handleFreezeHttp(
  store: FreezeStore,
  req: IncomingMessage,
  res: ServerResponse,
  opts: { env: Env; now?: () => number },
) {
  // Sec-Fetch-Site same-origin skips the allowlist for reads only; a write always needs an allowed Origin.
  if (req.method === "GET") {
    const refused = guard(req, opts, { windows: readWindows, prefix: "MIDBOOK_FREEZE", defaultLimit: DEFAULT_FREEZE_LIMIT, sameOriginGet: true })
    if (refused) return sendReply(req, res, refused)
  } else if (req.method === "POST") {
    const origin = req.headers.origin
    const refused = checkOrigin({ origin: Array.isArray(origin) ? origin[0] : origin, referer: undefined, env: opts.env })
    if (refused) return sendReply(req, res, { status: refused.status, json: { ok: false, error: "forbidden" }, close: true })
  }
  const admit = (frozen: boolean) =>
    guard(req, opts, {
      windows: frozen ? freezeWindows : unfreezeWindows,
      prefix: frozen ? "MIDBOOK_FREEZE_WRITE" : "MIDBOOK_UNFREEZE",
      defaultLimit: frozen ? DEFAULT_FREEZE_LIMIT : DEFAULT_UNFREEZE_LIMIT,
      sameOriginGet: false,
    })
  sendReply(req, res, await adaptNode(req, (r) => handleFreeze(r, store, opts.now, opts.env.MIDBOOK_FREEZE_ADMIN_TOKEN?.trim(), admit)))
}
