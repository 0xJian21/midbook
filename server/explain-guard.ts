// Origin allowlist and per-IP rate limit for POST /api/explain. Framework-agnostic: callers pass
// plain header/env/IP values. Runs before handleExplain so rejected requests never reach the model.

type Env = Record<string, string | undefined>
export type GuardResult = { status: number; json: { error: string }; headers?: Record<string, string> }

const DEFAULT_LIMIT = 30
const DEFAULT_WINDOW_MS = 60_000
const SWEEP_AT = 1000

const windows = new Map<string, { start: number; count: number }>()

export function resetExplainGuardForTests() {
  windows.clear()
}

const positiveInt = (v: string | undefined, fallback: number) => {
  const n = Number(v)
  return v?.trim() && Number.isInteger(n) && n > 0 ? n : fallback
}

function originOf(value: string): string | undefined {
  try {
    const u = new URL(value)
    return u.origin === "null" ? undefined : u.origin
  } catch {
    return undefined
  }
}

function originAllowed(origin: string, env: Env): boolean {
  const listed = (env.MIDBOOK_EXPLAIN_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  if (listed.length > 0) return listed.includes(origin)
  const u = new URL(origin)
  return (u.protocol === "http:" || u.protocol === "https:") && (u.hostname === "localhost" || u.hostname === "127.0.0.1")
}

export function clientIp(forwardedFor: string | undefined, remoteAddress: string | undefined): string {
  const ip = (forwardedFor?.split(",")[0].trim() || remoteAddress || "").replace(/^::ffff:/i, "")
  return ip || "unknown"
}

export function checkExplainRequest(req: {
  origin?: string
  referer?: string
  ip: string
  env: Env
  now: number
}): GuardResult | null {
  const raw = req.origin !== undefined ? req.origin : req.referer
  const origin = raw === undefined ? undefined : originOf(raw)
  if (origin === undefined || !originAllowed(origin, req.env)) {
    return { status: 403, json: { error: "Origin not allowed." } }
  }

  const limit = positiveInt(req.env.MIDBOOK_EXPLAIN_RATE_LIMIT, DEFAULT_LIMIT)
  const windowMs = positiveInt(req.env.MIDBOOK_EXPLAIN_RATE_WINDOW_MS, DEFAULT_WINDOW_MS)
  if (windows.size >= SWEEP_AT) {
    for (const [ip, w] of windows) if (req.now - w.start >= windowMs) windows.delete(ip)
  }
  let w = windows.get(req.ip)
  if (!w || req.now - w.start >= windowMs) {
    w = { start: req.now, count: 0 }
    windows.set(req.ip, w)
  }
  w.count++
  if (w.count > limit) {
    const retry = Math.max(1, Math.ceil((w.start + windowMs - req.now) / 1000))
    return { status: 429, json: { error: "Rate limit exceeded." }, headers: { "Retry-After": String(retry) } }
  }
  return null
}
