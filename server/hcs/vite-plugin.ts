import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import { loadEnv, type Plugin } from "vite"
import { executeIntent } from "../execute/execute.ts"
import { handleExecute } from "../execute/http.ts"
import { createLedger } from "../execute/ledger.ts"
import { demoSigner } from "../hl/signer.ts"
import { HcsConfigError, readConfigTopicId, resolveTopicId } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"
import { createAuditService, type AuditService, type PostError } from "./service.ts"

// `close` asks the transport to send `Connection: close` and drop the request, because an unread
// body may still be on the wire.
export type Reply = { status: number; json: unknown; close?: true }

export const MAX_BODY_BYTES = 4096

const POST_STATUS: Record<PostError, number> = {
  invalid_event: 400,
  message_too_large: 413,
  post_cap_reached: 429,
  not_configured: 503,
  hcs_submit_failed: 502,
}

export type AuditRequest = {
  method: string
  headers?: { host?: string; origin?: string; "content-type"?: string; "content-length"?: string }
  // Called only after the origin, offline, content-type and declared-length checks. Resolves to the
  // raw body text, or null when the body is over MAX_BODY_BYTES.
  readBody?: () => Promise<string | null>
}

export const fail = (status: number, error: string): Reply => ({ status, json: { ok: false, error } })
const tooLarge = (): Reply => ({ ...fail(413, "body_too_large"), close: true })

// POST can spend testnet HBAR, so a page from another origin must not be able to trigger it.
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

async function handlePost(service: AuditService, req: AuditRequest, offline: boolean): Promise<Reply> {
  const g = await guardedJson(req, offline, "invalid_event")
  if ("reply" in g) return g.reply
  const event = g.json
  // The browser may only send draft events.
  if (typeof event !== "object" || event === null || (event as { type?: unknown }).type !== "draft_event") {
    return fail(400, "invalid_event")
  }
  const r = await service.post(event as Parameters<AuditService["post"]>[0])
  return r.ok ? { status: 200, json: r } : fail(POST_STATUS[r.error], r.error)
}

// Transport-free request logic, so it is testable without a server.
export async function handleAudit(
  service: AuditService,
  req: AuditRequest,
  { offline = false }: { offline?: boolean } = {},
): Promise<Reply> {
  if (req.method === "POST") return handlePost(service, req, offline)
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  try {
    if (offline) return { status: 200, json: { configured: false, network: "testnet", topicId: null, events: [] } }
    return { status: 200, json: await service.list() }
  } catch (e) {
    // Fixed codes only: never echo error text.
    if (e instanceof HcsConfigError) return fail(503, "not_configured")
    return fail(502, "mirror_unavailable")
  }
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
// unhandled rejection in the dev server, and no error text is echoed. The body is read only after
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

function send(req: IncomingMessage, res: ServerResponse, reply: Reply) {
  res.statusCode = reply.status
  res.setHeader("content-type", "application/json")
  if (reply.close) {
    res.setHeader("connection", "close")
    res.end(JSON.stringify(reply.json), () => req.destroy())
  } else {
    res.end(JSON.stringify(reply.json))
  }
}

// Dev-server only: not part of the production bundle. /api/execute lives here because it must check
// approvals against this same AuditService, and post its audit event through it.
export function auditPlugin(): Plugin {
  return {
    name: "midbook-audit",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      const service = createAuditService({
        client: createSdkClient(env),
        fetch,
        getTopicId: () => (offline ? null : resolveTopicId(env, readConfigTopicId())),
        now: () => new Date(),
      })
      const ledger = createLedger(path.join(server.config.root, ".midbook", "m7-daily.json"))
      const deps = { audit: service, ledger, signer: demoSigner(), fetch, now: Date.now }

      server.middlewares.use("/api/audit", async (req, res) => {
        send(req, res, await handleNodeRequest(service, req, { offline }))
      })
      server.middlewares.use("/api/execute", async (req, res) => {
        send(req, res, await adaptNode(req, (r) => handleExecute(r, (body) => executeIntent(body, deps), { offline })))
      })
    },
  }
}
