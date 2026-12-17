import { loadEnv, type Plugin } from "vite"
import { handleChatHttp } from "../api/chat-route.ts"
import { handleTokensHttp } from "../api/tokens-route.ts"
import { handleReferenceHttp } from "../api/market-route.ts"
import { handleConfigHttp } from "../api/config-route.ts"

// Dev server: POST /api/chat and GET /api/tokens/trending. The request logic and its guards are in server/api/chat-route.ts, shared with the
// production server. Env is read per request so a key added to .env works without a restart. MIDBOOK_AUDIT_OFFLINE=1
// (tests) never reaches the model.
export function chatPlugin(): Plugin {
  return {
    name: "midbook-chat",
    configureServer(server) {
      const load = () => ({ ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env })
      server.middlewares.use("/api/chat", (req, res) => {
        const env = load()
        return handleChatHttp(req, res, { env, fetch, offline: env.MIDBOOK_AUDIT_OFFLINE === "1" })
      })
      server.middlewares.use("/api/config", (req, res) => handleConfigHttp(req, res, { env: load() }))
      server.middlewares.use("/api/tokens/trending", (req, res) => {
        const env = load()
        return handleTokensHttp(req, res, { env, fetch, offline: env.MIDBOOK_AUDIT_OFFLINE === "1" })
      })
      server.middlewares.use("/api/market/reference", (req, res) => {
        const env = load()
        return handleReferenceHttp(req, res, { env, fetch, offline: env.MIDBOOK_AUDIT_OFFLINE === "1" })
      })
    },
  }
}
