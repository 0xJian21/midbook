import { loadEnv, type Plugin } from "vite"
import { handleConnectorsHttp } from "../api/connectors-route.ts"
import { demoSignerConfigured } from "../hl/signer.ts"

// Dev server only: GET /api/connectors. The logic is in server/api/connectors-route.ts, shared with the production
// server. The signer check reads process.env, like the dev /api/execute (see server/hcs/vite-plugin.ts).
export function connectorsPlugin(): Plugin {
  return {
    name: "midbook-connectors",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      server.middlewares.use("/api/connectors", (req, res) => handleConnectorsHttp(req, res, { env, signerConfigured: () => demoSignerConfigured() }))
    },
  }
}
