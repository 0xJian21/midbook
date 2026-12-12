// POST /api/chat for the Vite dev server and the production server. Streams one chat turn as NDJSON
// events (tool cards, then the answer). Guards before any model call: the explain origin allowlist, a per-IP limit
// (MIDBOOK_CHAT_RATE_LIMIT, default 12, per MIDBOOK_CHAT_RATE_WINDOW_MS, default 60 s) and a per-session token cap
// (MIDBOOK_CHAT_SESSION_TOKENS, default 40,000) inside a per-IP daily cap (MIDBOOK_CHAT_IP_TOKENS, default 200,000 per
// UTC day), since the client picks the session id. Without OPENROUTER_API_KEY it answers 503 not_configured and the
// browser falls back to the rule-based chat. The key and model come from server-side env only.
import type { IncomingMessage, ServerResponse } from "node:http"
import { cleanPermissions } from "../../src/lib/permissions.ts"
import { runChat, type Attachment, type ChatContext, type ChatEnv, type ChatEvent, type ChatTurn } from "../chat/agent.ts"
import type { RateWindows } from "../explain-guard.ts"
import { clientIp } from "../explain-guard.ts"
import { fail, sendReply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>
export type ChatOptions = { env: Env; fetch: typeof globalThis.fetch; now?: () => number; offline?: boolean }

const MAX_BODY = 32 * 1024
const MAX_TURNS = 16
const MAX_TEXT = 4000
const DEFAULT_SESSION_TOKENS = 40_000
const DEFAULT_IP_TOKENS = 200_000
// Bounded like the rate windows: the oldest totals are forgotten first.
const MAX_SESSIONS = 5000

const windows: RateWindows = new Map()
// Tokens per `ip|sessionId` and per `day|ip`.
const spent = new Map<string, number>()
export const resetChatForTests = () => {
  windows.clear()
  spent.clear()
}

function add(key: string, delta: number) {
  const next = Math.max(0, (spent.get(key) ?? 0) + delta)
  spent.delete(key)
  spent.set(key, next)
  if (spent.size > MAX_SESSIONS) spent.delete(spent.keys().next().value!)
}

const positiveInt = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return v?.trim() && Number.isInteger(n) && n > 0 ? n : fallback
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const text = (x: unknown, max: number) => (typeof x === "string" && x.length <= max ? x : null)

function parseAttachment(x: unknown): Attachment | null {
  if (!isRecord(x)) return null
  if (x.kind === "news") {
    const title = text(x.title, 300)
    const sourceName = text(x.sourceName, 60)
    const url = text(x.url, 600)
    if (!title || !sourceName || !url || !url.startsWith("https://")) return null
    const excerpt = text(x.excerpt, 600)
    return { kind: "news", title, sourceName, url, ...(excerpt ? { excerpt } : {}) }
  }
  if (x.kind === "market") {
    const question = text(x.question, 300)
    const outcome = text(x.outcome, 60)
    if (!question || !outcome || typeof x.price !== "number" || !(x.price >= 0 && x.price <= 1)) return null
    return { kind: "market", question, outcome, price: x.price }
  }
  if (x.kind === "token") {
    const symbol = text(x.symbol, 16)
    const name = text(x.name, 60)
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)
    if (!symbol || !name) return null
    return { kind: "token", symbol, name, priceUsd: num(x.priceUsd), change24h: num(x.change24h) }
  }
  return null
}

export type ChatBody = { sessionId: string; turns: ChatTurn[]; context: ChatContext }

// Rebuilds the body from known fields only, so nothing extra reaches the prompt.
export function parseChatBody(body: unknown): ChatBody | null {
  if (!isRecord(body) || !isRecord(body.context)) return null
  const sessionId = text(body.sessionId, 64)
  if (!sessionId || !/^[\w-]+$/.test(sessionId)) return null
  if (!Array.isArray(body.turns) || body.turns.length === 0 || body.turns.length > MAX_TURNS) return null
  const turns: ChatTurn[] = []
  for (const t of body.turns) {
    if (!isRecord(t) || (t.role !== "user" && t.role !== "assistant")) return null
    const content = text(t.content, MAX_TEXT)
    if (content === null || !content.trim()) return null
    turns.push({ role: t.role, content })
  }
  if (turns.at(-1)!.role !== "user") return null
  const c = body.context
  const address = c.address === null || c.address === undefined ? null : text(c.address, 42)
  if (address !== null && !/^0x[0-9a-fA-F]{40}$/.test(address)) return null
  const raw = Array.isArray(c.attachments) ? c.attachments.slice(0, 8) : []
  const attachments = raw.map(parseAttachment)
  if (attachments.includes(null)) return null
  return { sessionId, turns, context: { address, attachments: attachments as Attachment[], rules: cleanPermissions(c.rules), ...(c.demo === true ? { demo: true } : {}) } }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) return undefined
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"))
  } catch {
    return undefined
  }
}

export async function handleChatHttp(req: IncomingMessage, res: ServerResponse, opts: ChatOptions) {
  const now = opts.now ?? Date.now
  if (req.method !== "POST") return sendReply(req, res, fail(405, "method_not_allowed"))
  const refused = guard(req, { env: opts.env, now }, { windows, prefix: "MIDBOOK_CHAT", defaultLimit: 12, sameOriginGet: false })
  if (refused) return sendReply(req, res, refused)
  const body = parseChatBody(await readBody(req))
  if (!body) return sendReply(req, res, fail(400, "invalid_request"))
  const key = opts.env.OPENROUTER_API_KEY
  if (!key || opts.offline) return sendReply(req, res, fail(503, "not_configured"))

  const header = req.headers["x-forwarded-for"]
  const ip = clientIp(opts.env, Array.isArray(header) ? header[0] : header, req.socket.remoteAddress)
  const session = `${ip}|${body.sessionId}`
  const daily = `${new Date(now()).toISOString().slice(0, 10)}|${ip}`
  const used = spent.get(session) ?? 0
  const budget = Math.min(
    positiveInt(opts.env.MIDBOOK_CHAT_SESSION_TOKENS, DEFAULT_SESSION_TOKENS) - used,
    positiveInt(opts.env.MIDBOOK_CHAT_IP_TOKENS, DEFAULT_IP_TOKENS) - (spent.get(daily) ?? 0),
  )
  if (budget <= 0) return sendReply(req, res, fail(429, "token_cap"))
  // Reserved before the model runs, so parallel turns cannot each spend the same budget; settled to the real use after.
  add(session, budget)
  add(daily, budget)

  res.statusCode = 200
  res.setHeader("content-type", "application/x-ndjson; charset=utf-8")
  res.setHeader("cache-control", "no-store")
  res.setHeader("x-accel-buffering", "no")
  // The client went away before the reply finished: stop the model loop and its upstream fetches, write nothing more.
  const ac = new AbortController()
  res.on("close", () => {
    if (!res.writableFinished) ac.abort()
  })
  const emit = (e: ChatEvent) => {
    if (!ac.signal.aborted) res.write(`${JSON.stringify(e)}\n`)
  }
  const env: ChatEnv = { OPENROUTER_API_KEY: key, OPENROUTER_MODEL: opts.env.OPENROUTER_MODEL, MIDBOOK_LLM_MODEL: opts.env.MIDBOOK_LLM_MODEL, MIDBOOK_ETH_RPC_URL: opts.env.MIDBOOK_ETH_RPC_URL }
  const tokens = await runChat(body.turns, body.context, { fetch: opts.fetch, env, now, key, budget, signal: ac.signal }, emit)
  add(session, tokens - budget)
  add(daily, tokens - budget)
  if (ac.signal.aborted) return
  emit({ type: "done", tokens: used + tokens })
  res.end()
}
