import type { IncomingMessage, ServerResponse } from "node:http"
import { loadEnv, type Plugin, type ViteDevServer } from "vite"
import { handleMcpHttp, handleX402Http } from "./http.ts"

type ConnectServer = { middlewares: ViteDevServer["middlewares"]; config: ViteDevServer["config"] }

function mount(server: ConnectServer) {
  const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
  server.middlewares.use("/api/x402/summary", (req: IncomingMessage, res: ServerResponse) => {
    handleX402Http(req, res)
  })
  server.middlewares.use("/api/mcp", (req: IncomingMessage, res: ServerResponse) => {
    void handleMcpHttp(req, res, { env })
  })
}

// Vite dev and preview: POST /api/mcp (JSON-RPC tools) and /api/x402/summary (always 402).
export function mcpPlugin(): Plugin {
  return { name: "midbook-mcp", configureServer: mount, configurePreviewServer: mount }
}
