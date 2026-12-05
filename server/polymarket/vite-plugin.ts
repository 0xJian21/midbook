import { loadEnv, type Plugin } from "vite"
import { handleTrendingHttp } from "../api/polymarket-route.ts"

// Dev server only (not preview), like the quote plugin: GET /api/polymarket/trending. The request logic and its guards are in
// server/api/polymarket-route.ts, shared with the production server. MIDBOOK_AUDIT_OFFLINE=1 (tests) never reaches the network.
export function polymarketPlugin(): Plugin {
  return {
    name: "midbook-polymarket",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      server.middlewares.use("/api/polymarket/trending", (req, res) => handleTrendingHttp(req, res, { env, fetch, offline }))
    },
  }
}
