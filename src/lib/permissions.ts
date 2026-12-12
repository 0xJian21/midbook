// The user's own hedge rules (Settings → Permissions), kept in this browser. They can only tighten the server's
// M6 policy: caps are clamped to the server caps and coins to the server's market list. The server still
// enforces its own caps on execute, so a bad stored value can never widen what is allowed.
import { DEFAULT_POLICY_CONFIG, type PolicyConfig } from "./policy/config.ts"
import { DRIFT_ALERT_PCT } from "./hedge.ts"

export const PERMISSIONS_KEY = "midbook.permissions.v1"

// "each": every move needs its own single-use approval. That is the only mode built.
export type ApprovalMode = "each"

export type Permissions = {
  maxOrderUsd: number
  maxDayUsd: number
  coins: string[]
  driftPct: number
  approval: ApprovalMode
}

export const DRIFT_MIN_PCT = 0.5
export const DRIFT_MAX_PCT = 20

const server = DEFAULT_POLICY_CONFIG

// The majors are on by default; the server's other markets can be ticked in Settings.
export const DEFAULT_COINS = ["BTC", "ETH", "SOL", "HYPE"].filter((c) => server.markets.includes(c))

export const DEFAULT_PERMISSIONS: Permissions = {
  maxOrderUsd: server.maxOrderUsd,
  maxDayUsd: server.maxDayUsd,
  coins: [...DEFAULT_COINS],
  driftPct: DRIFT_ALERT_PCT,
  approval: "each",
}

const clamp = (x: unknown, lo: number, hi: number, fallback: number) =>
  typeof x === "number" && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback

// Anything out of range is pulled back inside the server's limits; anything unreadable falls back to the default.
export function cleanPermissions(x: unknown): Permissions {
  const r = typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {}
  const maxOrderUsd = clamp(r.maxOrderUsd, 0, server.maxOrderUsd, server.maxOrderUsd)
  const coins = Array.isArray(r.coins) ? server.markets.filter((m) => (r.coins as unknown[]).includes(m)) : [...DEFAULT_COINS]
  return {
    maxOrderUsd,
    maxDayUsd: Math.max(maxOrderUsd, clamp(r.maxDayUsd, 0, server.maxDayUsd, server.maxDayUsd)),
    coins,
    driftPct: clamp(r.driftPct, DRIFT_MIN_PCT, DRIFT_MAX_PCT, DRIFT_ALERT_PCT),
    approval: "each",
  }
}

export function parsePermissions(raw: string | null): Permissions {
  if (raw === null) return DEFAULT_PERMISSIONS
  try {
    return cleanPermissions(JSON.parse(raw))
  } catch {
    return DEFAULT_PERMISSIONS
  }
}

// The M6 config the browser drafts against: the server's, narrowed to the user's caps and coins.
export const policyFor = (p: Permissions): PolicyConfig => ({
  ...server,
  maxOrderUsd: p.maxOrderUsd,
  maxDayUsd: p.maxDayUsd,
  markets: p.coins,
})

export function loadPermissions(): Permissions {
  try {
    return parsePermissions(localStorage.getItem(PERMISSIONS_KEY))
  } catch {
    return DEFAULT_PERMISSIONS
  }
}

export function savePermissions(p: Permissions): Permissions {
  const clean = cleanPermissions(p)
  localStorage.setItem(PERMISSIONS_KEY, JSON.stringify(clean))
  return clean
}
