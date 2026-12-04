import path from "node:path"
import { loadEnv, type Plugin } from "vite"
import { adaptNode, handleAuditHttp, sendReply } from "../api/audit-route.ts"
import { executeIntent } from "../execute/execute.ts"
import { handleExecute } from "../execute/http.ts"
import { createLedger } from "../execute/ledger.ts"
import { demoSigner } from "../hl/signer.ts"
import { readConfigTopicId, resolveTopicId } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"
import { createAuditService } from "./service.ts"

// Dev-server only: not part of the production bundle. The request logic is in server/api/audit-route.ts,
// shared with the production server. /api/execute is mounted here because it must check approvals
// against this same AuditService, and post its audit event through it.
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

      server.middlewares.use("/api/audit", (req, res) => handleAuditHttp(service, req, res, { offline }))
      server.middlewares.use("/api/execute", async (req, res) => {
        sendReply(req, res, await adaptNode(req, (r) => handleExecute(r, (body) => executeIntent(body, deps), { offline })))
      })
    },
  }
}
