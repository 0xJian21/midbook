import { loadEnv, type Plugin } from "vite"
import { handleEnsHttp } from "../api/eth-read-route.ts"

// Dev server only (not preview): GET /api/ens?address=0x… or GET /api/ens?agent=1. The request logic and its guards are in
// server/api/eth-read-route.ts, shared with the production server. MIDBOOK_AUDIT_OFFLINE=1 (tests) never reaches the network.
export function ensPlugin(): Plugin {
  return {
    name: "midbook-ens",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      server.middlewares.use("/api/ens", (req, res) => handleEnsHttp(req, res, { env, fetch, offline }))
    },
  }
}
