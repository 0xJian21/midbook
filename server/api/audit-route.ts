import type { IncomingMessage, ServerResponse } from "node:http"
import { validateEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import { isRecordableDraftEvent } from "../../src/lib/audit/draftEvents.ts"
import { clientIp, rateLimit, type RateWindows } from "../explain-guard.ts"
import type { AuditService, PostError } from "../audit/service.ts"
import { createApprovalTokens, type ApprovalTokens } from "./approval-tokens.ts"

// `close` asks the transport to send `Connection: close` and drop the request, because an unread
// body may still be on the wire.
export type Reply = { status: number; json: unknown; close?: true; headers?: Record<string, string> }

export const MAX_BODY_BYTES = 4096

const POST_STATUS: Record<PostError, number> = {
  invalid_event: 400,
  message_too_large: 413,
}

export type AuditRequest = {
  method: string
  headers?: {
    host?: string
    origin?: string
    "content-type"?: string
    "content-length"?: string
    // The approval token, sent only with kind "approved". Never part of the recorded event.
    "x-midbook-approval"?: string | string[]
    // The operator token, sent only to unfreeze via /api/freeze.
    "x-midbook-freeze-token"?: string | string[]
  }
  // Called only after the origin, offline, content-type and declared-length checks. Resolves to the
  // raw body text, or null when the body is over MAX_BODY_BYTES.
  readBody?: () => Promise<string | null>
}

export const fail = (status: number, error: string): Reply => ({ status, json: { ok: false, error } })
const tooLarge = (): Reply => ({ ...fail(413, "body_too_large"), close: true })

// POST records an audit event, so a page from another origin must not be able to trigger it.
function sameOrigin(h: AuditRequest["headers"]): boolean {
  if (!h?.origin || !h.host) return false
  try {
    return new URL(h.origin).host === h.host
  } catch {
    return false
  }
}

// The POST guards shared by /api/audit and /api/execute, in order: same origin, offline, JSON
// content-type, declared and actual size, then parse. `bad` is the code for an unreadable body.
export async function guardedJson(
  req: AuditRequest,
  offline: boolean,
  bad: string,
): Promise<{ reply: Reply } | { json: unknown }> {
  if (!sameOrigin(req.headers)) return { reply: fail(403, "forbidden") }
  if (offline) return { reply: fail(503, "not_configured") }
  if (req.headers?.["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return { reply: fail(415, "unsupported_media_type") }
  }
  if (Number(req.headers?.["content-length"]) > MAX_BODY_BYTES) return { reply: tooLarge() }
  const body = await req.readBody?.()
  if (body === null) return { reply: tooLarge() }
  if (body === undefined) return { reply: fail(400, bad) }
  try {
    return { json: JSON.parse(body) }
  } catch {
    return { reply: fail(400, bad) }
  }
}

// One token store per AuditService: the tokens belong to the process that records the drafts.
const tokenStores = new WeakMap<AuditService, ApprovalTokens>()
const tokensFor = (service: AuditService) => {
  let t = tokenStores.get(service)
  if (!t) tokenStores.set(service, (t = createApprovalTokens()))
  return t
}

async function handlePost(
  service: AuditService,
  req: AuditRequest,
  offline: boolean,
  tokens: ApprovalTokens,
): Promise<Reply> {
  const g = await guardedJson(req, offline, "invalid_event")
  if ("reply" in g) return g.reply
  // The browser may only send draft events. Validated here too, because the token check reads its fields.
  let e: AuditEvent
  try {
    e = validateEvent(g.json)
  } catch {
    return fail(400, "invalid_event")
  }
  // A session's anchored decision trail: a hash and counts, no approval involved.
  if (e.type === "session_ledger") {
    const r = await service.post(e)
    return r.ok ? { status: 200, json: r } : fail(POST_STATUS[r.error], r.error)
  }
  if (e.type !== "draft_event") return fail(400, "invalid_event")
  const sent = req.headers?.["x-midbook-approval"]
  const header = typeof sent === "string" && sent ? sent : undefined
  // A denied or rejected intent stays refused: no approval record and no token, however much was posted since.
  const intent = e.eventId.slice(0, e.eventId.lastIndexOf(":"))
  const refused =
    (await service.recorded(`${intent}:denied`)) !== null || (await service.recorded(`${intent}:rejected`)) !== null
  if (e.kind === "approved" && refused) return fail(403, "approval_token_invalid")
  if (e.kind === "approved") {
    const check = tokens.check(e, header)
    if (check !== "ok") return fail(403, check)
  }
  // A rejection ends the intent: no approval after it, whether or not the post succeeds.
  if (e.kind === "rejected") tokens.reject(e)
  const r = await service.post(e)
  if (!r.ok) return fail(POST_STATUS[r.error], r.error)
  if (e.kind === "approved") tokens.consume(e)
  // Issued with the response to the first recorded drafted post for an intent M6 allows. A repeated
  // drafted post gets a fresh one only by presenting the intent's current token (an expired one
  // counts): the event id is public in the trail once recorded, so it alone proves nothing.
  const stated = e.kind === "drafted" && isRecordableDraftEvent({ ...e, kind: "approved" }, Date.now())
  const approvalToken = !stated || refused ? undefined : !r.duplicate ? tokens.issue(e) : header && tokens.renew(e, header)
  return { status: 200, json: approvalToken ? { ...r, approvalToken } : r }
}

// Transport-free request logic, so it is testable without a server.
export async function handleAudit(
  service: AuditService,
  req: AuditRequest,
  { offline = false, tokens = tokensFor(service) }: { offline?: boolean; tokens?: ApprovalTokens } = {},
): Promise<Reply> {
  if (req.method === "POST") return handlePost(service, req, offline, tokens)
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  if (offline) return { status: 200, json: { configured: false, events: [] } }
  return { status: 200, json: await service.list() }
}

// Buffers at most MAX_BODY_BYTES; null when the body is bigger. Reading stops at the first chunk
// that crosses the limit (leaving the loop destroys the stream), so an oversize body is not drained.
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  try {
    for await (const chunk of req) {
      size += (chunk as Buffer).length
      if (size > MAX_BODY_BYTES) return null
      chunks.push(chunk as Buffer)
    }
  } catch {
    throw new BodyReadError()
  }
  return Buffer.concat(chunks).toString("utf8")
}

class BodyReadError extends Error {}

// Adapts a node request. Never rejects: an aborted upload or a throwing service must not become an
// unhandled rejection in the server, and no error text is echoed. The body is read only after
// the origin, offline, content-type and content-length checks pass.
export async function handleNodeRequest(
  service: AuditService,
  req: IncomingMessage,
  opts: { offline?: boolean } = {},
): Promise<Reply> {
  return adaptNode(req, (r) => handleAudit(service, r, opts))
}

export async function adaptNode(req: IncomingMessage, handle: (r: AuditRequest) => Promise<Reply>): Promise<Reply> {
  try {
    return await handle({ method: req.method ?? "GET", headers: req.headers, readBody: () => readBody(req) })
  } catch (e) {
    return e instanceof BodyReadError ? fail(400, "bad_request") : fail(502, "internal_error")
  }
}

// Writes a Reply. `close` drops the connection after the reply, since an unread body may remain.
export function sendReply(req: IncomingMessage, res: ServerResponse, reply: Reply) {
  res.statusCode = reply.status
  res.setHeader("content-type", "application/json")
  for (const [k, v] of Object.entries(reply.headers ?? {})) res.setHeader(k, v)
  if (reply.close) {
    res.setHeader("connection", "close")
    res.end(JSON.stringify(reply.json), () => req.destroy())
  } else {
    res.end(JSON.stringify(reply.json))
  }
}

const DEFAULT_AUDIT_LIMIT = 60
const auditWindows: RateWindows = new Map()
export const resetAuditGuardForTests = () => auditWindows.clear()

// POST is rate limited per IP before its body is read, with its own counter: MIDBOOK_AUDIT_RATE_LIMIT (default 60)
// per MIDBOOK_AUDIT_RATE_WINDOW_MS (default 60 s); keying follows MIDBOOK_TRUST_PROXY (see clientIp).
// Reads are not limited.
export async function handleAuditHttp(
  service: AuditService,
  req: IncomingMessage,
  res: ServerResponse,
  opts: { offline?: boolean; env?: Record<string, string | undefined>; now?: () => number } = {},
) {
  const { offline, env = {}, now = Date.now } = opts
  if (req.method === "POST") {
    const forwarded = req.headers["x-forwarded-for"]
    const limited = rateLimit(
      auditWindows,
      clientIp(env, Array.isArray(forwarded) ? forwarded[0] : forwarded, req.socket.remoteAddress),
      { MIDBOOK_EXPLAIN_RATE_LIMIT: env.MIDBOOK_AUDIT_RATE_LIMIT, MIDBOOK_EXPLAIN_RATE_WINDOW_MS: env.MIDBOOK_AUDIT_RATE_WINDOW_MS },
      now(),
      DEFAULT_AUDIT_LIMIT,
    )
    if (limited) return sendReply(req, res, { status: 429, json: { ok: false, error: "rate_limited" }, headers: limited.headers, close: true })
  }
  sendReply(req, res, await handleNodeRequest(service, req, { offline }))
}
