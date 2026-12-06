// GET /api/config (v4): public settings the browser needs at runtime. Today only the Privy app id, which is a public
// identifier (Privy shows it to every visitor), read from server-side env PRIVY_APP_ID. Nothing secret is ever here.
import type { IncomingMessage, ServerResponse } from "node:http"

type Env = Record<string, string | undefined>

export function publicConfig(env: Env) {
  const id = env.PRIVY_APP_ID?.trim() ?? ""
  return { ok: true, privyAppId: /^[A-Za-z0-9_-]{8,64}$/.test(id) ? id : null }
}

export function handleConfigHttp(req: IncomingMessage, res: ServerResponse, { env }: { env: Env }) {
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  if (req.method !== "GET") {
    res.statusCode = 405
    return res.end(JSON.stringify({ ok: false, error: "method_not_allowed" }))
  }
  res.statusCode = 200
  res.end(JSON.stringify(publicConfig(env)))
}
