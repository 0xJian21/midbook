// Origin allowlist and per-IP rate limit for POST /api/explain. Framework-agnostic: callers pass
// plain header/env/IP values. Runs before handleExplain so rejected requests never reach the model.

type Env = Record<string, string | undefined>
export type GuardResult = { status: number; json: { error: string }; headers?: Record<string, string> }

const DEFAULT_LIMIT = 30
const DEFAULT_WINDOW_MS = 60_000
// Hard cap on tracked IPs, so unique (or spoofed) addresses cannot grow the map without bound.
const MAX_ENTRIES = 10_000

const windows: RateWindows = new Map()

export function resetExplainGuardForTests() {
  windows.clear()
}

export const explainGuardSizeForTests = () => windows.size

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

// Behind a proxy (MIDBOOK_TRUST_PROXY=1) key on the rightmost X-Forwarded-For hop, the one the proxy
// appended; earlier hops are client-supplied. Otherwise ignore the header and use the socket address.
export function clientIp(env: Env, forwardedFor: string | undefined, remoteAddress: string | undefined): string {
  const lastHop = env.MIDBOOK_TRUST_PROXY === "1" ? forwardedFor?.split(",").at(-1)?.trim() : undefined
  const ip = (lastHop || remoteAddress || "").replace(/^::ffff:/i, "")
  return ip || "unknown"
}

// Per-IP fixed-window rate limit, shared by /api/explain and POST /api/mcp (each with its own map).
// MIDBOOK_EXPLAIN_RATE_LIMIT and MIDBOOK_EXPLAIN_RATE_WINDOW_MS set both limits.
export type RateWindows = Map<string, { start: number; count: number }>

export function rateLimit(
  windows: RateWindows,
  ip: string,
  env: Env,
  now: number,
  defaultLimit = DEFAULT_LIMIT,
): GuardResult | null {
  const limit = positiveInt(env.MIDBOOK_EXPLAIN_RATE_LIMIT, defaultLimit)
  const windowMs = positiveInt(env.MIDBOOK_EXPLAIN_RATE_WINDOW_MS, DEFAULT_WINDOW_MS)
  // Insertion order is window-start order (a restarted window is re-inserted), so expired entries
  // are at the front: stop at the first live one and the sweep costs only what it deletes.
  for (const [ip, w] of windows) {
    if (now - w.start < windowMs) break
    windows.delete(ip)
  }
  let w = windows.get(ip)
  if (!w || now - w.start >= windowMs) {
    if (w) windows.delete(ip)
    else if (windows.size >= MAX_ENTRIES) windows.delete(windows.keys().next().value!)
    w = { start: now, count: 0 }
    windows.set(ip, w)
  }
  w.count++
  if (w.count > limit) {
    const retry = Math.max(1, Math.ceil((w.start + windowMs - now) / 1000))
    return { status: 429, json: { error: "Rate limit exceeded." }, headers: { "Retry-After": String(retry) } }
  }
  return null
}

// The Origin header (or Referer, if there is no Origin) must be in MIDBOOK_EXPLAIN_ALLOWED_ORIGINS.
export function checkOrigin(req: { origin?: string; referer?: string; env: Env }): GuardResult | null {
  const raw = req.origin !== undefined ? req.origin : req.referer
  const origin = raw === undefined ? undefined : originOf(raw)
  if (origin === undefined || !originAllowed(origin, req.env)) {
    return { status: 403, json: { error: "Origin not allowed." } }
  }
  return null
}

export function checkExplainRequest(req: {
  origin?: string
  referer?: string
  ip: string
  env: Env
  now: number
}): GuardResult | null {
  const refused = checkOrigin(req)
  if (refused) return refused
  return rateLimit(windows, req.ip, req.env, req.now)
}
