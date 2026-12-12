// GET /api/freeze -> { ok, frozen, updatedAt }; POST /api/freeze { frozen: boolean } toggles the M6 freeze that
// /api/execute enforces. Same guards as /api/execute: explain origin allowlist and a per-IP rate limit (refused
// requests never read the body), then same-origin JSON capped at 4 KB, strict body, fixed error codes.
// Anyone who passes those guards can toggle: unfreezing has no stronger proof (see docs/SECURITY_AUDIT.md SA-22).
import type { IncomingMessage, ServerResponse } from "node:http"
import type { RateWindows } from "../explain-guard.ts"
import type { FreezeStore } from "../execute/freeze.ts"
import { adaptNode, fail, guardedJson, sendReply, type AuditRequest, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>

const DEFAULT_FREEZE_LIMIT = 30
// Separate counters: a flood of reads (every Execute panel reads on mount) must never lock out the freeze itself.
const readWindows: RateWindows = new Map()
const writeWindows: RateWindows = new Map()

export const resetFreezeGuardForTests = () => {
  readWindows.clear()
  writeWindows.clear()
}

// Transport-free request logic, so it is testable without a server.
export async function handleFreeze(req: AuditRequest, store: FreezeStore, now: () => number = Date.now): Promise<Reply> {
  if (req.method === "GET") return { status: 200, json: { ok: true, ...store.get() } }
  if (req.method !== "POST") return fail(405, "method_not_allowed")
  const g = await guardedJson(req, false, "invalid_request")
  if ("reply" in g) return g.reply
  const b = g.json
  if (typeof b !== "object" || b === null || Array.isArray(b) || Object.keys(b).join() !== "frozen" || typeof (b as { frozen: unknown }).frozen !== "boolean") {
    return fail(400, "invalid_request")
  }
  try {
    return { status: 200, json: { ok: true, ...store.set((b as { frozen: boolean }).frozen, now()) } }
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
  const read = req.method === "GET"
  const refused = guard(req, opts, {
    windows: read ? readWindows : writeWindows,
    prefix: read ? "MIDBOOK_FREEZE" : "MIDBOOK_FREEZE_WRITE",
    defaultLimit: DEFAULT_FREEZE_LIMIT,
    sameOriginGet: read,
  })
  if (refused) return sendReply(req, res, refused)
  sendReply(req, res, await adaptNode(req, (r) => handleFreeze(r, store, opts.now)))
}
