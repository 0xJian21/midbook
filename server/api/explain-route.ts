import type { IncomingMessage, ServerResponse } from "node:http"
import { handleExplain } from "../explain.ts"
import { checkExplainRequest, clientIp } from "../explain-guard.ts"

const MAX_BODY_BYTES = 16 * 1024

type Env = Record<string, string | undefined>

// `getEnv` is called per request, so env edits and Vite's loadEnv result are read fresh each time.
export type ExplainContext = { getEnv: () => Env; fetch: typeof globalThis.fetch; now: () => number }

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

// POST /api/explain for every host (Vite dev, preview, production). The key is read from
// server-side env only, so it cannot reach the client bundle.
export async function handleExplainHttp(req: IncomingMessage, res: ServerResponse, ctx: ExplainContext) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." })
  const env = ctx.getEnv()
  const header = (name: string) => {
    const v = req.headers[name]
    return Array.isArray(v) ? v[0] : v
  }
  const rejected = checkExplainRequest({
    origin: header("origin"),
    referer: header("referer"),
    ip: clientIp(env, header("x-forwarded-for"), req.socket.remoteAddress),
    env,
    now: ctx.now(),
  })
  if (rejected) {
    for (const [k, v] of Object.entries(rejected.headers ?? {})) res.setHeader(k, v)
    return send(res, rejected.status, rejected.json)
  }
  const { status, json } = await handleExplain(
    await readJson(req),
    { OPENROUTER_API_KEY: env.OPENROUTER_API_KEY, MIDBOOK_LLM_MODEL: env.MIDBOOK_LLM_MODEL },
    ctx.fetch,
  )
  send(res, status, json)
}
