// POST /api/execute: the same guards as POST /api/audit (same origin, JSON, at most 4 KB, fixed
// error codes), then one executeIntent call. Offline (Playwright) never executes.
import type { ExecuteReply } from "../../src/lib/execute.ts"
import { fail, guardedJson, type AuditRequest, type Reply } from "../hcs/vite-plugin.ts"

const STATUS: Partial<Record<string, number>> = {
  invalid_request: 400,
  not_configured: 503,
  signer_unavailable: 503,
  ledger_unavailable: 503,
  market_unavailable: 503,
  internal_error: 500,
}

export async function handleExecute(
  req: AuditRequest,
  run: (body: unknown) => Promise<ExecuteReply>,
  { offline = false }: { offline?: boolean } = {},
): Promise<Reply> {
  if (req.method !== "POST") return fail(405, "method_not_allowed")
  const g = await guardedJson(req, offline, "invalid_request")
  if ("reply" in g) return g.reply
  const r = await run(g.json)
  // Refusals before signing are 4xx/5xx; an order that reached the exchange is always 200.
  return { status: r.ok ? 200 : (STATUS[r.error] ?? 409), json: r }
}
