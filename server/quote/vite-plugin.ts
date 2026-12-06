import { loadEnv, type Plugin } from "vite"
import { handleDefiHttp, handleQuoteHttp } from "../api/eth-read-route.ts"

// Dev server only (not preview): GET /api/quote?underlying=ETH&amount=3, GET /api/defi/lp and GET /api/defi/aave. The request logic and its guards are in
// server/api/eth-read-route.ts, shared with the production server. MIDBOOK_AUDIT_OFFLINE=1 (tests) never reaches the network.
export function quotePlugin(): Plugin {
  return {
    name: "midbook-quote",
    configureServer(server) {
      const env = { ...loadEnv(server.config.mode, server.config.envDir || server.config.root, ""), ...process.env }
      const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
      server.middlewares.use("/api/quote", (req, res) => handleQuoteHttp(req, res, { env, fetch, offline }))
      // The DeFi reads (LP positions, Aave rates) share the quote's RPC; the middleware strips the mount path.
      server.middlewares.use("/api/defi", (req, res) => handleDefiHttp(Object.assign(req, { url: `/api/defi${req.url ?? ""}` }), res, { env, fetch, offline }))
    },
  }
}
