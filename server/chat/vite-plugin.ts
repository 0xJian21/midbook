import { loadEnv, type Plugin } from "vite"
import { handleChatHttp } from "../api/chat-route.ts"

// Dev server: POST /api/chat. The request logic and its guards are in server/api/chat-route.ts, shared with the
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
    },
  }
}
