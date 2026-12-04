import { loadEnv, type Plugin } from "vite"
import { DEFAULT_ETH_RPC_URL } from "../eth.ts"
import { getQuote, type QuoteError } from "./quote.ts"

const STATUS: Record<QuoteError, number> = { no_pool: 404, invalid_amount: 400, rpc_failed: 502, bad_response: 502 }

// Dev-server only (not preview): GET /api/quote?underlying=ETH&amount=3. Read-only; it only does an
// eth_call. The optional RPC url is server-side env only. Fixed error codes, never upstream text.
export function quotePlugin(): Plugin {
  return {
    name: "midbook-quote",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      const rpcUrl = env.MIDBOOK_ETH_RPC_URL || DEFAULT_ETH_RPC_URL
      server.middlewares.use("/api/quote", async (req, res) => {
        const send = (status: number, json: unknown) => {
          res.statusCode = status
          res.setHeader("content-type", "application/json")
          res.end(JSON.stringify(json))
        }
        if (req.method !== "GET") return send(405, { ok: false, error: "method_not_allowed" })
        // Tests set this so nothing reaches the network; they mock /api/quote instead.
        if (offline) return send(502, { ok: false, error: "rpc_failed" })
        const q = new URL(req.url ?? "", "http://localhost").searchParams
        const r = await getQuote(q.get("underlying") ?? "", q.get("amount") ?? "", { fetch, rpcUrl })
        send(r.ok ? 200 : STATUS[r.error], r)
      })
    },
  }
}
