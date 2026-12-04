import { loadEnv, type Plugin } from "vite"
import { HcsConfigError, readConfigTopicId, resolveTopicId } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"
import { createAuditService, type AuditService } from "./service.ts"

type Reply = { status: number; json: unknown }

// Transport-free request logic, so it is testable without a server. Read-only: only scripts post.
export async function handleAudit(
  service: AuditService,
  req: { method: string },
  { offline = false }: { offline?: boolean } = {},
): Promise<Reply> {
  if (req.method !== "GET") return { status: 405, json: { ok: false, error: "method_not_allowed" } }
  try {
    if (offline) return { status: 200, json: { configured: false, network: "testnet", topicId: null, events: [] } }
    return { status: 200, json: await service.list() }
  } catch (e) {
    // Fixed codes only: never echo error text.
    if (e instanceof HcsConfigError) return { status: 503, json: { ok: false, error: "not_configured" } }
    return { status: 502, json: { ok: false, error: "mirror_unavailable" } }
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
        const reply = await handleAudit(service, { method: req.method ?? "GET" }, { offline })
        res.statusCode = reply.status
        res.setHeader("content-type", "application/json")
        res.end(JSON.stringify(reply.json))
      })
    },
  }
}
