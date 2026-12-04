import { loadEnv, type Connect, type Plugin } from "vite"
import { handleExplainHttp } from "./api/explain-route.ts"

// Mounts POST /api/explain in the dev and preview servers. The request logic is in
// server/api/explain-route.ts, shared with the production server.
export function explainPlugin(): Plugin {
  let mode = "development"
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/explain") return next()
    return handleExplainHttp(req, res, {
      getEnv: () => ({ ...loadEnv(mode, process.cwd(), ""), ...process.env }),
      fetch,
      now: Date.now,
    })
  }
  return {
    name: "midbook-explain",
    configResolved: (config) => {
      mode = config.mode
    },
    configureServer: (server) => {
      server.middlewares.use(middleware)
    },
    configurePreviewServer: (server) => {
      server.middlewares.use(middleware)
    },
  }
}
