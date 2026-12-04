import type { IncomingMessage, ServerResponse } from "node:http"
import { loadEnv, type Connect, type Plugin } from "vite"
import { handleExplain } from "./explain.ts"
import { checkExplainRequest, clientIp } from "./explain-guard.ts"

const MAX_BODY_BYTES = 16 * 1024

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    return undefined
  }
}

function send(res: ServerResponse, status: number, json: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json")
  res.end(JSON.stringify(json))
}

// Mounts POST /api/explain in the dev and preview servers. The key is read from server-side env
// only (never a VITE_ name, never `define`), so it cannot reach the client bundle.
export function explainPlugin(): Plugin {
  let mode = "development"
  const middleware: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/explain") return next()
    if (req.method !== "POST") return send(res, 405, { error: "Use POST." })
    const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env }
    const header = (name: string) => {
      const v = req.headers[name]
      return Array.isArray(v) ? v[0] : v
    }
    const rejected = checkExplainRequest({
      origin: header("origin"),
      referer: header("referer"),
      ip: clientIp(header("x-forwarded-for"), req.socket.remoteAddress),
      env,
      now: Date.now(),
    })
    if (rejected) {
      for (const [k, v] of Object.entries(rejected.headers ?? {})) res.setHeader(k, v)
      return send(res, rejected.status, rejected.json)
    }
    const { status, json } = await handleExplain(
      await readJson(req),
      { OPENROUTER_API_KEY: env.OPENROUTER_API_KEY, MIDBOOK_LLM_MODEL: env.MIDBOOK_LLM_MODEL },
      fetch,
    )
    send(res, status, json)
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
