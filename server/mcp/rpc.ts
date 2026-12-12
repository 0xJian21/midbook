// Minimal MCP JSON-RPC (initialize, tools/list, tools/call). Notifications have no response.
import { callTool, MCP_PROTOCOL_VERSION, serverInfo, TOOLS, type ToolDeps } from "./tools.ts"

export type JsonRpcReq = { jsonrpc?: string; id?: unknown; method?: unknown; params?: unknown }
export type JsonRpcRes = { jsonrpc: "2.0"; id: unknown; result?: unknown; error?: { code: number; message: string } }

export type RpcDeps = ToolDeps & { env?: Record<string, string | undefined> }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const isId = (v: unknown) => v === undefined || v === null || typeof v === "string" || (typeof v === "number" && Number.isFinite(v))

// One request object; a batch (array) is an invalid request. An invalid request is always answered, with id null
// unless it had a valid id (JSON-RPC 2.0 section 5), so it is never mistaken for a notification.
export async function handleMcpRequest(msg: unknown, deps: RpcDeps = {}): Promise<JsonRpcRes | null> {
  if (!isObj(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string" || !isId(msg.id) || (msg.params !== undefined && !isObj(msg.params))) {
    const id = isObj(msg) && isId(msg.id) ? (msg.id ?? null) : null
    return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid request." } }
  }
  const id = msg.id
  const notify = id === undefined
  const fail = (code: number, message: string): JsonRpcRes | null => (notify ? null : { jsonrpc: "2.0", id: id ?? null, error: { code, message } })
  const ok = (result: unknown): JsonRpcRes | null => (notify ? null : { jsonrpc: "2.0", id, result })

  const method = msg.method
  const params = isObj(msg.params) ? msg.params : {}

  if (method === "notifications/initialized" || method === "notifications/cancelled") return null
  if (method === "ping") return ok({})

  if (method === "initialize") {
    return ok({
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: serverInfo(deps.env ?? {}),
      instructions:
        "Read-only Midbook tools over hedge groups. No execution. A separate HTTP endpoint, GET /api/x402/summary, answers 402; Midbook does not settle payments.",
    })
  }

  if (method === "tools/list") return ok({ tools: TOOLS })

  if (method === "tools/call") {
    const name = typeof params.name === "string" ? params.name : ""
    const args = isObj(params.arguments) ? params.arguments : {}
    if (!name) return fail(-32602, "name is required.")
    const r = await callTool(name, args, deps)
    if (!r.ok) {
      return ok({ content: [{ type: "text", text: r.error }], isError: true })
    }
    return ok({ content: [{ type: "text", text: JSON.stringify(r.data) }], isError: false })
  }

  return fail(-32601, `Method not found: ${method}`)
}
