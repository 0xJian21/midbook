import { loadEnv, type Plugin } from "vite"
import { handleAuditHttp } from "../api/audit-route.ts"
import { readConfigTopicId, resolveTopicId } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"
import { createAuditService } from "./service.ts"

// Dev-server only: not part of the production bundle. The request logic is in server/api/audit-route.ts,
// shared with the production server.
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
      server.middlewares.use("/api/audit", (req, res) => handleAuditHttp(service, req, res, { offline }))
    },
  }
}
