// Pure policy checks. Nothing here executes orders, reads the clock or does I/O.
// Every public function returns a typed decision and never throws on bad input.
import { formatUsd } from "../hedge"
import type { PolicyConfig } from "./config"

export type DenyReason =
  | "over_order_cap"
  | "over_day_cap"
  | "venue_not_allowed"
  | "market_not_allowed"
  | "timeout"
  | "error"
  | "missing_data"
  | "invalid_data"

export type Decision =
  | { kind: "allow"; rule: "within_caps" }
  | { kind: "deny"; reason: DenyReason; message: string }

// Owned by the caller. Every function returns a new object instead of mutating it.
export type PolicyState = {
  // UTC day (YYYY-MM-DD) that dayNotionalUsd counts.
  day: string
  dayNotionalUsd: number
}

export type Verdict = { decision: Decision; state: PolicyState }

export const INITIAL_POLICY_STATE: PolicyState = { day: "", dayNotionalUsd: 0 }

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

const isAmount = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0

// null for anything that is not a valid timestamp (NaN, Infinity, out of Date range).
function utcDay(now: unknown): string | null {
  if (typeof now !== "number") return null
  const d = new Date(now)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

const usedToday = (state: PolicyState, day: string) => (state.day === day ? state.dayNotionalUsd : 0)

function checkOrder(state: PolicyState, config: PolicyConfig, request: OrderRequest | undefined): Decision {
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
  if (!isAmount(state.dayNotionalUsd)) return deny("invalid_data", "today's recorded usage is corrupt.")
  if (!isAmount(config.maxOrderUsd) || !isAmount(config.maxDayUsd)) {
    return deny("invalid_data", "the caps in the policy config are not valid amounts.")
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
  return { decision: checkOrder(state, config, request), state }
}

// Call after an order is approved, with the same notional and time that were checked.
export function recordOrder(state: PolicyState, notionalUsd: number, now: number): PolicyState {
  const day = new Date(now).toISOString().slice(0, 10)
  return { ...state, day, dayNotionalUsd: usedToday(state, day) + notionalUsd }
}
