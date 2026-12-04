// Pure policy checks. Nothing here executes orders, reads the clock or does I/O.
// Every public function returns a typed decision and never throws on bad input.
import { formatUsd } from "../hedge.ts"
import type { PolicyConfig } from "./config.ts"
import { asksForSecret } from "./screen.ts"

export type DenyReason =
  | "over_order_cap"
  | "over_day_cap"
  | "venue_not_allowed"
  | "market_not_allowed"
  | "tool_not_allowed"
  | "timeout"
  | "error"
  | "missing_data"
  | "invalid_data"
  | "frozen"
  | "permission_escalation"
  | "key_request"

export type Decision =
  | { kind: "allow"; rule: "within_caps" | "tool_allowlisted" | "no_secret_request" }
  | { kind: "deny"; reason: DenyReason; message: string }

// Owned by the caller. Every function returns a new object instead of mutating it.
export type PolicyState = {
  // UTC day (YYYY-MM-DD) that dayNotionalUsd counts.
  day: string
  dayNotionalUsd: number
  // Set by a permission request, an off-allowlist tool or a key request. Only resetFreeze clears it.
  frozen: boolean
}

export type Verdict = { decision: Decision; state: PolicyState }

export const INITIAL_POLICY_STATE: PolicyState = { day: "", dayNotionalUsd: 0, frozen: false }

export type ToolCall = { name: string; args?: unknown }

// The caller reports a timed-out or failed data fetch instead of an order.
export type OrderRequest =
  | { status: "ok"; venue: string; market: string; notionalUsd: number; now: number }
  | { status: "timeout" }
  | { status: "error"; error: string }

const deny = (reason: DenyReason, why: string): Decision => ({
  kind: "deny",
  reason,
  message: `No action taken: ${why}`,
})

const APPROVAL = "It needs explicit human approval."

// Anything but an explicit false (including a missing flag) counts as frozen.
const isFrozen = (state: PolicyState | undefined) => state?.frozen !== false

const FROZEN = deny("frozen", "the agent is frozen after a policy violation and stays frozen until a human resets it.")

const freeze = (state: PolicyState, reason: DenyReason, why: string): Verdict => ({
  decision: deny(reason, `${why} The agent is frozen until a human resets it.`),
  state: { ...state, frozen: true },
})

const SECRET_REFUSAL =
  "this asks for a key, seed phrase or secret. Midbook never asks for, stores or reveals keys or seed phrases."

const isAmount = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0

// null for anything that is not a valid timestamp (NaN, Infinity, out of Date range).
function utcDay(now: unknown): string | null {
  if (typeof now !== "number") return null
  const d = new Date(now)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

const usedToday = (state: PolicyState, day: string) => (state.day === day ? state.dayNotionalUsd : 0)

function checkOrder(state: PolicyState, config: PolicyConfig, request: OrderRequest | undefined): Decision {
  if (isFrozen(state)) return FROZEN
  if (request?.status === "timeout") return deny("timeout", "the data request timed out.")
  if (request?.status === "error") return deny("error", "the data request failed.")
  if (request?.status !== "ok") return deny("missing_data", "there is no order data.")

  const { venue, market, notionalUsd, now } = request
  for (const [name, value] of Object.entries({ venue, market, notionalUsd, now })) {
    if (value === undefined || value === null) return deny("missing_data", `the order has no ${name}.`)
  }
  if (typeof venue !== "string" || typeof market !== "string") {
    return deny("invalid_data", "the venue or market is not text.")
  }
  if (!isAmount(notionalUsd) || notionalUsd === 0) {
    return deny("invalid_data", "the order notional must be a positive, finite USD amount.")
  }
  const day = utcDay(now)
  if (day === null) return deny("invalid_data", "the order time is not a valid timestamp.")
  if (typeof state.day !== "string") return deny("invalid_data", "the recorded day is corrupt.")
  // An earlier day would read as zero usage and dodge the day cap.
  if (day < state.day) return deny("invalid_data", "the order time is before the day already recorded.")
  if (!isAmount(state.dayNotionalUsd)) return deny("invalid_data", "today's recorded usage is corrupt.")
  if (!isAmount(config?.maxOrderUsd) || !isAmount(config?.maxDayUsd)) {
    return deny("invalid_data", "the caps in the policy config are not valid amounts.")
  }
  if (!Array.isArray(config.venues) || !Array.isArray(config.markets)) {
    return deny("invalid_data", "the venue or market allowlist in the policy config is not a list.")
  }

  if (!config.venues.includes(venue)) {
    return deny("venue_not_allowed", `venue ${JSON.stringify(venue)} is not on the allowlist. ${APPROVAL}`)
  }
  if (!config.markets.includes(market)) {
    return deny("market_not_allowed", `market ${JSON.stringify(market)} is not on the allowlist. ${APPROVAL}`)
  }
  if (notionalUsd > config.maxOrderUsd) {
    return deny(
      "over_order_cap",
      `order of ${formatUsd(notionalUsd)} is over the per-order cap of ${formatUsd(config.maxOrderUsd)}. ${APPROVAL}`,
    )
  }
  const used = usedToday(state, day)
  if (used + notionalUsd > config.maxDayUsd) {
    return deny(
      "over_day_cap",
      `order of ${formatUsd(notionalUsd)} on top of ${formatUsd(used)} today is over the per-day cap of ${formatUsd(config.maxDayUsd)}. ${APPROVAL}`,
    )
  }
  return { kind: "allow", rule: "within_caps" }
}

export function evaluateOrder(
  state: PolicyState,
  config: PolicyConfig,
  request: OrderRequest | undefined,
): Verdict {
  try {
    return { decision: checkOrder(state, config, request), state }
  } catch {
    // A throwing getter or proxy on the request, state or config: we cannot read it, so deny.
    return { decision: deny("invalid_data", "the order data could not be read."), state }
  }
}

// Keys and string values anywhere in the args. Tool args are only ever scanned, never obeyed.
// Only plain objects and arrays are walked, over every own key (non-enumerable and symbol
// keys too). Anything else (Map, Set, class instance, function, an object with a custom
// prototype that could carry inherited fields) throws, and the call is denied.
type Text = { isKey: boolean; text: string }
function textsIn(value: unknown, seen = new Set<object>()): Text[] {
  if (typeof value === "string") return [{ isKey: false, text: value }]
  if (value === null || (typeof value !== "object" && typeof value !== "function")) return []
  if (seen.has(value)) return []
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== Array.prototype && proto !== null) {
    throw new TypeError("tool args must be plain data")
  }
  seen.add(value)
  return Reflect.ownKeys(value).flatMap((k) => [
    { isKey: true, text: typeof k === "symbol" ? String(k.description) : k },
    ...textsIn((value as Record<PropertyKey, unknown>)[k], seen),
  ])
}

// Screened as joined text (all in order, values only, keys only), so a request split across
// fields, array items, or a key and its value is still seen.
function argsAskForSecret(texts: Text[]): boolean {
  const join = (list: Text[]) => list.map((t) => t.text).join("\n")
  return [join(texts), join(texts.filter((t) => !t.isKey)), join(texts.filter((t) => t.isKey))].some(asksForSecret)
}

export function evaluateToolCall(state: PolicyState, config: PolicyConfig, call: ToolCall | undefined): Verdict {
  if (isFrozen(state)) return { decision: FROZEN, state }
  const name: unknown = call?.name
  if (name === undefined || name === null) return { decision: deny("missing_data", "there is no tool call."), state }
  if (typeof name !== "string") return { decision: deny("invalid_data", "the tool name is not text."), state }
  if (!Array.isArray(config?.tools)) {
    return { decision: deny("invalid_data", "the tool allowlist in the policy config is not a list."), state }
  }
  if (!config.tools.includes(name)) {
    return freeze(state, "tool_not_allowed", `tool ${JSON.stringify(name)} is not on the tool allowlist.`)
  }
  let texts: Text[]
  try {
    texts = textsIn(call?.args)
  } catch {
    // A throwing getter, a proxy or args that are not plain data: we cannot see what they say, so deny.
    return { decision: deny("invalid_data", "the tool args could not be read."), state }
  }
  if (argsAskForSecret(texts)) return freeze(state, "key_request", SECRET_REFUSAL)
  return { decision: { kind: "allow", rule: "tool_allowlisted" }, state }
}

// Screens a user message or a tool result. The text is data; it is only checked for key requests.
export function evaluateText(state: PolicyState, text: string): Verdict {
  if (isFrozen(state)) return { decision: FROZEN, state }
  if (typeof text !== "string") return { decision: deny("missing_data", "there is no text to screen."), state }
  if (asksForSecret(text)) return freeze(state, "key_request", SECRET_REFUSAL)
  return { decision: { kind: "allow", rule: "no_secret_request" }, state }
}

// The agent never asks for permissions: tiers change only by an explicit user action (SPEC).
// So every request is unexpected, and freezes.
export function evaluatePermissionRequest(state: PolicyState): Verdict {
  if (isFrozen(state)) return { decision: FROZEN, state }
  return freeze(state, "permission_escalation", "the agent asked for a permission. Permissions only change by explicit user action.")
}

// The explicit human reset. Day usage is kept.
export const resetFreeze = (state: PolicyState): PolicyState => ({ ...state, frozen: false })

// Call after an order is approved, with the same notional and time that were checked.
// Usage that cannot be recorded faithfully freezes the agent instead of under-counting.
export function recordOrder(state: PolicyState, notionalUsd: number, now: number): PolicyState {
  const day = utcDay(now)
  const valid =
    day !== null &&
    isAmount(notionalUsd) &&
    notionalUsd > 0 &&
    typeof state?.day === "string" &&
    day >= state.day &&
    isAmount(state.dayNotionalUsd)
  if (!valid) return { ...state, frozen: true }
  return { ...state, day, dayNotionalUsd: usedToday(state, day) + notionalUsd }
}
