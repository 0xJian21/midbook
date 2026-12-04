import type { IncomingMessage, ServerResponse } from "node:http"
import { NO_SETTLEMENT, PAYMENT_REQUIRED_HEADER, paymentRequired, paymentRequiredHeader, X402_PATH } from "./challenge.ts"
import { clientIp, rateLimit, type RateWindows } from "../explain-guard.ts"
import { handleMcpRequest, type RpcDeps } from "./rpc.ts"

const mcpWindows: RateWindows = new Map()

export function resetMcpRateLimitForTests() {
  mcpWindows.clear()
}

const MAX_BODY_BYTES = 16 * 1024

function send(res: ServerResponse, status: number, json: unknown, headers: Record<string, string> = {}) {
  res.statusCode = status
  res.setHeader("content-type", "application/json")
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
  res.end(JSON.stringify(json))
}

async function readJson(req: IncomingMessage): Promise<unknown | undefined> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    return undefined
  }
}

function requestUrl(req: IncomingMessage, path: string): string {
  const host = typeof req.headers.host === "string" && req.headers.host ? req.headers.host : "localhost"
  return `http://${host}${path}`
}

// GET (or any method) /api/x402/summary: always 402. A PAYMENT-SIGNATURE header is ignored; we do not settle.
export function handleX402Http(req: IncomingMessage, res: ServerResponse) {
  const body = paymentRequired(requestUrl(req, X402_PATH))
  return send(res, 402, body, { [PAYMENT_REQUIRED_HEADER]: paymentRequiredHeader(body) })
}

// POST /api/mcp: one MCP JSON-RPC message. Read-only tools; not the 402 gate.
export async function handleMcpHttp(req: IncomingMessage, res: ServerResponse, deps: RpcDeps = {}) {
  if (req.method !== "POST") return send(res, 405, { error: "Use POST." })
  // Same per-IP limiter and clientIp() as /api/explain (MIDBOOK_TRUST_PROXY=1 uses the rightmost X-Forwarded-For hop).
  const env = deps.env ?? {}
  const xff = req.headers["x-forwarded-for"]
  const ip = clientIp(env, Array.isArray(xff) ? xff.at(-1) : xff, req.socket.remoteAddress)
  const limited = rateLimit(mcpWindows, ip, env, Date.now())
  if (limited) return send(res, limited.status, limited.json, limited.headers)
  const msg = await readJson(req)
  if (msg === undefined || typeof msg !== "object" || msg === null) {
    return send(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error." } })
  }
  const out = await handleMcpRequest(msg as { jsonrpc?: string; id?: unknown; method?: unknown; params?: unknown }, deps)
  if (out === null) {
    res.statusCode = 204
    return res.end()
  }
  return send(res, 200, out)
}

export { X402_PATH, NO_SETTLEMENT }
