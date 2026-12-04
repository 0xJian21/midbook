// Opt-in live smoke. Not part of CI or `pnpm test`. Run: pnpm mcp:smoke
// 1) Speaks MCP JSON-RPC to the in-process server: initialize, tools/list, tools/call group_summary (demo).
// 2) Starts a one-shot HTTP server and GETs /api/x402/summary (unpaid) — expects 402, empty accepts.
// Read-only; no wallet, no facilitator, no keys.
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { handleX402Http } from "../server/mcp/http.ts"
import { handleMcpRequest } from "../server/mcp/rpc.ts"
import { PAYMENT_REQUIRED_HEADER } from "../server/mcp/challenge.ts"

const rpc = (id: number, method: string, params?: unknown) =>
  handleMcpRequest({ jsonrpc: "2.0", id, method, params })

const init = await rpc(1, "initialize")
const info = (init?.result as { serverInfo: { name: string }; protocolVersion: string }) ?? {}
console.log(`initialize: ${info.serverInfo?.name} protocol ${info.protocolVersion}`)

const listed = await rpc(2, "tools/list")
const listedResult = listed?.result as { tools: { name: string }[] } | undefined
if (!listedResult?.tools) {
  console.error("tools/list failed", listed)
  process.exit(1)
}
const tools = listedResult.tools.map((t) => t.name)
console.log(`tools/list: ${tools.join(", ")}`)

const called = await rpc(3, "tools/call", { name: "group_summary", arguments: { demo: true } })
const payload = called?.result as { content: { text: string }[]; isError: boolean }
if (!called || payload.isError) {
  console.error("group_summary failed", called)
  process.exit(1)
}
const summary = JSON.parse(payload.content[0].text) as { source: string; groups: { underlying: string; driftPct: number | null; flags: string[] }[] }
console.log(`group_summary (demo): source=${summary.source} groups=${summary.groups.map((g) => `${g.underlying}${g.driftPct === null ? "" : ` drift ${g.driftPct}%`}`).join(", ")}`)

const server = createServer((req, res) => handleX402Http(req, res))
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r))
const port = (server.address() as AddressInfo).port
const res = await fetch(`http://127.0.0.1:${port}/api/x402/summary`)
const body = (await res.json()) as { x402Version: number; accepts: unknown[]; error: string }
const header = res.headers.get(PAYMENT_REQUIRED_HEADER)
server.close()
if (res.status !== 402 || !Array.isArray(body.accepts) || body.accepts.length !== 0 || !header) {
  console.error("expected 402 with empty accepts", res.status, body)
  process.exit(1)
}
console.log(`GET /api/x402/summary: HTTP ${res.status} x402Version=${body.x402Version} accepts=[]`)
console.log(`challenge: ${body.error}`)
