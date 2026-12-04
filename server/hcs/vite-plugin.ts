import type { IncomingMessage } from "node:http"
import { loadEnv, type Plugin } from "vite"
import { HcsConfigError, readConfigTopicId, resolveTopicId } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"
import { createAuditService, type AuditService, type PostError } from "./service.ts"

type Reply = { status: number; json: unknown }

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
  headers?: { host?: string; origin?: string; "content-type"?: string }
  // Raw body text. null means the body was over MAX_BODY_BYTES.
  body?: string | null
}

const fail = (status: number, error: string): Reply => ({ status, json: { ok: false, error } })

// POST can spend testnet HBAR, so a page from another origin must not be able to trigger it.
function sameOrigin(h: AuditRequest["headers"]): boolean {
  if (!h?.origin || !h.host) return false
  try {
    return new URL(h.origin).host === h.host
  } catch {
    return false
  }
}

async function handlePost(service: AuditService, req: AuditRequest, offline: boolean): Promise<Reply> {
  if (!sameOrigin(req.headers)) return fail(403, "forbidden")
  if (offline) return fail(503, "not_configured")
  if (req.headers?.["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return fail(415, "unsupported_media_type")
  }
  if (req.body === null || req.body === undefined) return fail(413, "body_too_large")
  let event: unknown
  try {
    event = JSON.parse(req.body)
  } catch {
    return fail(400, "invalid_event")
  }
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

// Buffers at most MAX_BODY_BYTES; null when the body is bigger. An oversize body is drained, not
// buffered, so the socket stays open for the 413 reply.
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  try {
    for await (const chunk of req) {
      size += (chunk as Buffer).length
      if (size <= MAX_BODY_BYTES) chunks.push(chunk as Buffer)
    }
  } catch {
    throw new BodyReadError()
  }
  return size > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString("utf8")
}

class BodyReadError extends Error {}

// Adapts a node request. Never rejects: an aborted upload or a throwing service must not become an
// unhandled rejection in the dev server, and no error text is echoed. The origin is checked before
// any body is read.
export async function handleNodeRequest(
  service: AuditService,
  req: IncomingMessage,
  opts: { offline?: boolean } = {},
): Promise<Reply> {
  const method = req.method ?? "GET"
  const base = { method, headers: req.headers }
  try {
    if (method !== "POST" || !sameOrigin(req.headers)) return await handleAudit(service, base, opts)
    return await handleAudit(service, { ...base, body: await readBody(req) }, opts)
  } catch (e) {
    return e instanceof BodyReadError ? fail(400, "bad_request") : fail(502, "internal_error")
  }
}

// Dev-server only: not part of the production bundle.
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

      server.middlewares.use("/api/audit", async (req, res) => {
        const reply = await handleNodeRequest(service, req, { offline })
        res.statusCode = reply.status
        res.setHeader("content-type", "application/json")
        res.end(JSON.stringify(reply.json))
      })
    },
  }
}
