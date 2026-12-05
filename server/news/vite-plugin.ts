import { loadEnv, type Plugin } from "vite"
import { handleNewsArticleHttp, handleNewsFeedHttp } from "../api/news-route.ts"

// Dev server only (not preview), like the quote plugin: GET /api/news/feed and GET /api/news/article. The request logic and
// its guards are in server/api/news-route.ts, shared with the production server. MIDBOOK_AUDIT_OFFLINE=1 (tests) never reaches the network.
export function newsPlugin(): Plugin {
  return {
    name: "midbook-news",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      server.middlewares.use("/api/news/feed", (req, res) => handleNewsFeedHttp(req, res, { env, fetch, offline }))
      server.middlewares.use("/api/news/article", (req, res) => handleNewsArticleHttp(req, res, { env, fetch, offline }))
    },
  }
}
