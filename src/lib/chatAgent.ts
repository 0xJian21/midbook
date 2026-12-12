// What the chat agent checks, as plain data: one portfolio in, the tool-card results, the headline,
// the group to talk about and the fix M6 would allow. Pure: no I/O; only intent ids are random.
import type { ChatTarget, Headline, Risk, Snapshot, ToolStep } from "./chatStore"
import { describeDraft, draftHedgeFix, ruleLine, type Draft } from "./draft.ts"
import { DEFAULT_PERMISSIONS, policyFor, type Permissions } from "./permissions.ts"
import { pct, signedUsd, size, unsignedPct } from "./format.ts"
import {
  LIQ_DISTANCE_ALERT_PCT,
  formatPrice,
  formatUsd,
  groupLegs,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  type HedgeGroup,
} from "./hedge.ts"
import type { Portfolio } from "./hyperliquid.ts"

export type Analysis = {
  steps: ToolStep[]
  headline: Headline
  snapshot: Snapshot
  // The intent M6 was asked about for the focus group, if it has drifted.
  fix: Draft | null
}

const MAX_DETAIL = 12
const cap = (lines: string[]) =>
  lines.length <= MAX_DETAIL ? lines : [...lines.slice(0, MAX_DETAIL - 1), `…and ${lines.length - MAX_DETAIL + 1} more`]

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)

// Never a raw address on screen: the signed-in wallet is "your wallet", any other read is "this wallet".
export const targetLabel = (t: ChatTarget, own?: string | null) =>
  t.kind === "demo" ? "the demo portfolio" : own && own.toLowerCase() === t.address.toLowerCase() ? "your wallet" : "this wallet"

// Spot long vs perp short across the hedged groups: how much of the spot the shorts cover, and the USD left uncovered.
export function headlineOf(groups: HedgeGroup[], driftPct = DEFAULT_PERMISSIONS.driftPct): Headline {
  const hedged = groups.filter((g) => g.hedged)
  const spot = hedged.reduce((s, g) => s + (g.spotNotional ?? 0), 0)
  const short = hedged.reduce((s, g) => s + g.perpShortNotional, 0)
  const exposedUsd = hedged.reduce((s, g) => s + Math.abs((g.spotNotional ?? 0) - g.perpShortNotional), 0)
  const risk: Risk = hedged.some((g) => isLiqAlert(g.liqDistance))
    ? "breached"
    : hedged.some((g) => isDriftAlert(g.drift, driftPct))
      ? "drifting"
      : "healthy"
  return { hedgedPct: spot > 0 ? (short / spot) * 100 : null, exposedUsd, groups: hedged.length, risk }
}

// The group a fix is stated for: the most drifted one M6 allows a fix for, else the most drifted one.
// Without drift: the one nearest liquidation, else the biggest.
function pickFocus(hedged: HedgeGroup[], fixes: Map<string, Draft>, driftPct: number): HedgeGroup | null {
  const drifted = hedged.filter((g) => isDriftAlert(g.drift, driftPct)).sort((a, b) => Math.abs(b.drift!) - Math.abs(a.drift!))
  const allowed = drifted.find((g) => fixes.get(g.underlying)?.decision.kind === "allow")
  if (allowed ?? drifted[0]) return allowed ?? drifted[0]
  const nearLiq = hedged.filter((g) => isLiqAlert(g.liqDistance)).sort((a, b) => Math.abs(a.liqDistance!) - Math.abs(b.liqDistance!))
  if (nearLiq[0]) return nearLiq[0]
  return [...hedged].sort((a, b) => (b.spotNotional ?? 0) - (a.spotNotional ?? 0))[0] ?? null
}

// fixedNotionalUsd: the chat's Adjust size, stated instead of the full drift gap. M6 still checks it.
// rules: the user's Permissions (drift threshold, caps and coins), which only tighten the server's.
export function analyse(p: Portfolio, now: number, fixedNotionalUsd?: number, rules: Permissions = DEFAULT_PERMISSIONS): Analysis {
  const config = policyFor(rules)
  const groups = groupLegs(p.positions, p.balances, p.markets)
  const hedged = groups.filter((g) => g.hedged)
  const ungrouped = groups.filter((g) => !g.hedged)
  const fixes = new Map<string, Draft>()
  for (const g of hedged.filter((g) => isDriftAlert(g.drift, rules.driftPct))) {
    const d = draftHedgeFix(g, config, undefined, now, fixedNotionalUsd)
    if (d) fixes.set(g.underlying, d)
  }
  const focus = pickFocus(hedged, fixes, rules.driftPct)
  const fix = focus ? (fixes.get(focus.underlying) ?? null) : null

  const steps: ToolStep[] = [
    readStep(p),
    groupStep(hedged, ungrouped, rules.driftPct),
    fundingStep(hedged),
    liqStep(hedged),
    policyStep(hedged, fixes, fix, rules),
  ]
  return {
    steps,
    headline: headlineOf(groups, rules.driftPct),
    snapshot: {
      groups,
      account: { accountValue: p.accountValue, totalMarginUsed: p.totalMarginUsed },
      focus: focus?.underlying ?? null,
    },
    fix,
  }
}

function readStep(p: Portfolio): ToolStep {
  const perps = p.positions.map((x) => {
    const n = Number(x.szi)
    return `${x.coin} perp ${n < 0 ? "short" : "long"} ${size(Math.abs(n))} (${formatUsd(Math.abs(Number(x.positionValue)))})`
  })
  const spot = p.balances.filter((b) => Number(b.total) !== 0).map((b) => `${b.coin} spot ${size(Number(b.total))}`)
  return {
    id: "read",
    title: "Read Hyperliquid positions",
    result: `${plural(perps.length, "perp")}, ${plural(spot.length, "spot balance")} · account ${formatUsd(Number(p.accountValue))}`,
    detail: cap([...perps, ...spot, `Public info API, read-only, no keys.`]),
    status: "ok",
  }
}

function groupStep(hedged: HedgeGroup[], ungrouped: HedgeGroup[], driftPct: number): ToolStep {
  const lines = hedged.map(
    (g) =>
      `${g.underlying}: spot ${formatUsd(g.spotNotional ?? 0)} vs short ${formatUsd(g.perpShortNotional)}, drift ${pct(g.drift!)}${
        isDriftAlert(g.drift, driftPct) ? (g.drift! > 0 ? " (under-hedged)" : " (over-hedged)") : ""
      }`,
  )
  if (ungrouped.length > 0) lines.push(`Ungrouped legs (no drift computed): ${ungrouped.map((g) => g.underlying).join(", ")}`)
  const drifted = hedged.filter((g) => isDriftAlert(g.drift, driftPct)).map((g) => g.underlying)
  return {
    id: "groups",
    title: "Grouped hedges",
    result:
      hedged.length === 0
        ? "No spot + perp short pairs"
        : `${plural(hedged.length, "hedge group")}${drifted.length ? `, ${list(drifted)} drifted past ${driftPct}%` : `, all within ${driftPct}%`}`,
    detail: cap(lines.length ? lines : ["A hedge group is a spot balance and a perp short on the same underlying."]),
    status: drifted.length ? "warn" : "ok",
  }
}

function fundingStep(hedged: HedgeGroup[]): ToolStep {
  const priced = hedged.filter((g) => g.fundingAnnualPct !== null)
  const weight = priced.reduce((s, g) => s + g.perpShortNotional, 0)
  const apr = weight > 0 ? priced.reduce((s, g) => s + g.fundingAnnualPct! * g.perpShortNotional, 0) / weight : null
  return {
    id: "funding",
    title: "Checked funding",
    result: apr === null ? "No hedge groups to check" : `${pct(apr)} APR on the shorts, ${apr >= 0 ? "you're earning" : "you're paying"}`,
    detail: cap(
      priced.map(
        (g) =>
          `${g.underlying}: ${pct(g.fundingAnnualPct!)} a year (${pct(g.fundingHourlyPct!, 5)} an hour)${
            g.fundingReceivedUsd === null ? "" : `, ${signedUsd(g.fundingReceivedUsd)} received since open`
          }`,
      ),
    ),
    status: apr !== null && apr < 0 ? "warn" : "ok",
  }
}

function liqStep(hedged: HedgeGroup[]): ToolStep {
  const known = hedged.filter((g) => g.liqDistance !== null && !isLiqDistanceAbsurd(g.liqDistance))
  const closest = [...known].sort((a, b) => Math.abs(a.liqDistance!) - Math.abs(b.liqDistance!))[0]
  const near = closest !== undefined && isLiqAlert(closest.liqDistance)
  return {
    id: "liq",
    title: "Liquidation distance",
    result: closest
      ? `${closest.underlying} ${unsignedPct(Math.abs(closest.liqDistance!))} away${near ? `, under ${LIQ_DISTANCE_ALERT_PCT}%` : ""}`
      : "No liquidation price on the shorts",
    detail: cap(
      hedged.map((g) =>
        g.liqDistance === null || g.perp?.liquidationPx == null
          ? `${g.underlying}: no liquidation price reported`
          : `${g.underlying}: liq ${formatPrice(Number(g.perp.liquidationPx))} vs mark ${formatPrice(g.mark!)}, ${pct(g.liqDistance)}${
              isLiqDistanceAbsurd(g.liqDistance) ? " (account-wide, portfolio margin)" : ""
            }`,
      ),
    ),
    status: near ? "error" : "ok",
  }
}

function policyStep(hedged: HedgeGroup[], fixes: Map<string, Draft>, fix: Draft | null, rules: Permissions): ToolStep {
  const c = policyFor(rules)
  const caps = `Caps: ${formatUsd(c.maxOrderUsd)} per order, ${formatUsd(c.maxDayUsd)} per day, Hyperliquid testnet only.`
  const lines = [...fixes.values()].map((d) => `${d.underlying}: ${describeDraft(d)}. ${ruleLine(d.decision, c)}`)
  let result: string
  if (hedged.length === 0) result = "Nothing to fix"
  else if (!fix) result = `No fix needed, drift within ${rules.driftPct}%`
  else if (fix.decision.kind === "allow") result = `${fix.underlying} fix (${formatUsd(fix.notionalUsd)}) within your limits`
  else result = `${fix.underlying} fix (${formatUsd(fix.notionalUsd)}) is over the caps`
  return {
    id: "policy",
    title: "Policy check",
    result,
    detail: [...cap(lines), caps],
    status: fix && fix.decision.kind === "deny" ? "warn" : "ok",
  }
}
