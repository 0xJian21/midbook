import type { IncomingMessage } from "node:http"
import { loadEnv, type Plugin } from "vite"
import type { AuditEvent } from "../../src/lib/audit/audit.ts"
import { HcsConfigError, readConfigTopicId, resolveTopicId } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"
import { createAuditService, type AuditService, type PostError } from "./service.ts"

const MAX_BODY_BYTES = 2048

const POST_STATUS: Record<PostError, number> = {
  not_configured: 503,
  invalid_event: 400,
  message_too_large: 400,
  post_cap_reached: 429,
  hcs_submit_failed: 502,
}

type Reply = { status: number; json: unknown }

// Transport-free request logic, so it is testable without a server.
export async function handleAudit(
  service: AuditService,
  req: { method: string; body: string },
  { offline = false }: { offline?: boolean } = {},
): Promise<Reply> {
  try {
    if (req.method === "GET") {
      if (offline) return { status: 200, json: { configured: false, network: "testnet", topicId: null, events: [] } }
      return { status: 200, json: await service.list() }
    }
    if (req.method !== "POST") return { status: 405, json: { ok: false, error: "method_not_allowed" } }

    if (Buffer.byteLength(req.body) > MAX_BODY_BYTES) return { status: 413, json: { ok: false, error: "body_too_large" } }
    let event: AuditEvent
    try {
      event = JSON.parse(req.body)
    } catch {
      return { status: 400, json: { ok: false, error: "invalid_json" } }
    }
    const result = await service.post(event)
    return result.ok ? { status: 200, json: result } : { status: POST_STATUS[result.error], json: result }
  } catch (e) {
    // Fixed codes only: never echo error text.
    if (e instanceof HcsConfigError) return { status: 503, json: { ok: false, error: "not_configured" } }
    return { status: 502, json: { ok: false, error: "mirror_unavailable" } }
  }
}

// Reads at most MAX_BODY_BYTES + 1 bytes: enough to tell the body is too large.
async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    chunks.push(chunk)
    total += chunk.length
    if (total > MAX_BODY_BYTES) break
  }
  return Buffer.concat(chunks).toString("utf8")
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
        const reply = await handleAudit(
          service,
          { method: req.method ?? "GET", body: req.method === "POST" ? await readBody(req) : "" },
          { offline },
        )
        res.statusCode = reply.status
        res.setHeader("content-type", "application/json")
        res.end(JSON.stringify(reply.json))
      })
    },
  }
}
