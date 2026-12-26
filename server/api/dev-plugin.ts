import path from "node:path"
import { loadEnv, type Plugin } from "vite"
import { handleAuditHttp } from "./audit-route.ts"
import { handleFreezeHttp } from "./freeze-route.ts"
import { handleHealthHttp } from "./health-route.ts"
import { handleExecuteHttp, handleExecutePreviewHttp } from "./execute-route.ts"
import { createFreezeStore } from "../execute/freeze.ts"
import { createLedger } from "../execute/ledger.ts"
import { demoSigner, demoSignerConfigured } from "../hl/signer.ts"
import { createAuditService } from "../audit/service.ts"

// Dev-server only: not part of the production bundle. The request logic is in server/api/audit-route.ts
// and server/api/execute-route.ts, shared with the production server. /api/execute is mounted here
// because it must check approvals against this same AuditService, and record its audit event through it.
// The signer reads process.env (`pnpm dev:testnet` loads .env into it), never Vite's loadEnv result.
export function apiPlugin(): Plugin {
  return {
    name: "midbook-api",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      const service = createAuditService({ now: () => new Date() })
      const ledger = createLedger(path.join(server.config.root, ".midbook", "m7-daily.json"))
      const freeze = createFreezeStore(path.join(server.config.root, ".midbook", "m7-freeze.json"))
      const deps = { audit: service, ledger, freeze, signer: demoSigner(), fetch, now: Date.now }

      server.middlewares.use("/api/health", handleHealthHttp)
      server.middlewares.use("/api/audit", (req, res) => handleAuditHttp(service, req, res, { offline, env }))
      server.middlewares.use("/api/execute", (req, res) =>
        handleExecuteHttp(deps, req, res, { offline, env, configured: () => demoSignerConfigured() }),
      )
      server.middlewares.use("/api/freeze", (req, res) => handleFreezeHttp(freeze, req, res, { env }))
      server.middlewares.use("/api/execute-preview", (req, res) => handleExecutePreviewHttp(req, res, { fetch, offline, env }))
    },
  }
}
