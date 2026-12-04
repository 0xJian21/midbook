import { loadEnv, type Plugin } from "vite"
import { DEFAULT_ETH_RPC_URL } from "../eth.ts"
import { agentIdentity, resolveIdentity } from "./ens.ts"

const ADDRESS = /^0x[0-9a-fA-F]{40}$/

// Dev-server only (not preview): GET /api/ens?address=0x… or GET /api/ens?agent=1. Read-only eth_calls over the
// shared keyless RPC. Replies {ok:true,name,avatar} (name null when there is none) or {ok:false}; never upstream text.
export function ensPlugin(): Plugin {
  return {
    name: "midbook-ens",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      const rpcUrl = env.MIDBOOK_ETH_RPC_URL || DEFAULT_ETH_RPC_URL
      server.middlewares.use("/api/ens", async (req, res) => {
        const send = (status: number, json: unknown) => {
          res.statusCode = status
          res.setHeader("content-type", "application/json")
          res.end(JSON.stringify(json))
        }
        if (req.method !== "GET") return send(405, { ok: false, error: "method_not_allowed" })
        // Tests set this so nothing reaches the network; they mock /api/ens instead.
        if (offline) return send(502, { ok: false })
        const q = new URL(req.url ?? "", "http://localhost").searchParams
        if (q.get("agent") === "1") {
          const { ens } = await agentIdentity(env, { fetch })
          return send(200, { ok: true, name: ens?.name ?? null, avatar: ens?.avatar ?? null })
        }
        const address = q.get("address") ?? ""
        if (!ADDRESS.test(address)) return send(400, { ok: false })
        const r = await resolveIdentity(address, { fetch, rpcUrl })
        if (!r.ok) return send(502, { ok: false })
        send(200, { ok: true, name: r.identity?.name ?? null, avatar: r.identity?.avatar ?? null })
      })
    },
  }
}
