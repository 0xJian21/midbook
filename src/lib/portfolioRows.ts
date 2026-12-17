// The interactive portfolio view's model: one row per position per wallet, the header figures, the filters and the
// per-asset hedge coverage. Pure. A missing number is null (shown as a dash), never $0.
import type { AggregatedPortfolio } from "./aggregate"
import { balanceUsd, isSmallBalance, isSmallPerp, SMALL_USD } from "./dust"
import {
  annualizedFundingPct,
  currentFundingPct,
  DRIFT_ALERT_PCT,
  groupLegs,
  isDriftAlert,
  isLiqAlert,
  liqDistancePct,
  STABLECOINS,
  underlyingOf,
  type HedgeGroup,
} from "./hedge"
import type { History } from "./history"
import type { Portfolio } from "./hyperliquid"
import { cleanLinks, itemsOf, parseLinks, type Link } from "./portfolioModel"
import type { PredictionPosition } from "./predictions"
import { readWalletSession } from "./walletSession"

export type RowKind = "spot" | "long" | "short" | "cash" | "prediction"
export type Venue = "Hyperliquid" | "Polymarket"

export type PortfolioRow = {
  // Same scheme as the Item ids ("<address>:spot:<coin>", "<address>:perp:<coin>"); a prediction keeps its own id.
  id: string
  address: string
  venue: Venue
  kind: RowKind
  // The underlying (UETH is ETH); for a prediction, the outcome.
  coin: string
  // For a prediction, the market title.
  label: string
  // Coins or shares, absolute.
  size: number
  // Gross notional. null = unpriced.
  valueUsd: number | null
  // Signed exposure: spot and long perp +, short perp -, cash and predictions 0.
  deltaUsd: number | null
  entryPx: number | null
  markPx: number | null
  // Perps and predictions only: spot has no cost basis here.
  unrealizedPnlUsd: number | null
  // Market rate per hour and per year; positive = longs pay shorts.
  fundingHourlyPct: number | null
  fundingAnnualPct: number | null
  // To the holder: a short earns the rate, a long pays it.
  carryPerDayUsd: number | null
  // Funding received since the perp opened (HL cumFunding.sinceOpen, sign flipped).
  fundingSinceOpenUsd: number | null
  liqPx: number | null
  liqDistancePct: number | null
  leverage: { type: string; value: number } | null
  // Under $1 or unpriced (dust.ts).
  small: boolean
  hedged: boolean
  // Drift of the hedge group this row is in; null outside one.
  driftPct: number | null
}

// Links are kept per wallet (or demo), like chats.
export const linksKey = (demo: boolean) => `midbook.links.v1:${demo ? "demo" : (readWalletSession()?.address.toLowerCase() ?? "guest")}`

export const readLinks = (demo: boolean): Link[] => parseLinks(localStorage.getItem(linksKey(demo)))

const num = (x: string | null | undefined) => {
  const n = x === null || x === undefined ? NaN : Number(x)
  return Number.isFinite(n) ? n : null
}

export function rowsOf(list: { address: string; portfolio: Portfolio }[], predictions: PredictionPosition[], links: Link[] = []): PortfolioRow[] {
  const linked = new Set(
    cleanLinks(links, itemsOf(list)).flatMap((l) => ("perpId" in l ? [l.spotId, l.perpId] : [])),
  )
  const rows: PortfolioRow[] = []
  for (const { address, portfolio: p } of list) {
    const groups = new Map(groupLegs(p.positions, p.balances, p.markets).map((g) => [g.underlying, g]))
    for (const x of p.positions) {
      const szi = Number(x.szi)
      if (!Number.isFinite(szi) || szi === 0) continue
      const market = p.markets[x.coin]
      const value = Math.abs(Number(x.positionValue))
      const short = szi < 0
      const group = groups.get(x.coin)
      const id = `${address}:perp:${x.coin}`
      const markPx = market?.markPx ?? null
      const liqPx = num(x.liquidationPx)
      const since = num(x.cumFunding?.sinceOpen)
      rows.push({
        id,
        address,
        venue: "Hyperliquid",
        kind: short ? "short" : "long",
        coin: x.coin,
        label: x.coin,
        size: Math.abs(szi),
        valueUsd: value,
        deltaUsd: short ? -value : value,
        entryPx: num(x.entryPx),
        markPx,
        unrealizedPnlUsd: num(x.unrealizedPnl),
        fundingHourlyPct: market ? currentFundingPct(market.funding) : null,
        fundingAnnualPct: market ? annualizedFundingPct(market.funding) : null,
        carryPerDayUsd: market ? (short ? 1 : -1) * market.funding * 24 * value : null,
        fundingSinceOpenUsd: since === null ? null : 0 - since,
        liqPx,
        liqDistancePct: markPx === null ? null : liqDistancePct(liqPx, markPx),
        leverage: x.leverage,
        small: isSmallPerp(x),
        hedged: (short && group?.hedged === true) || linked.has(id),
        driftPct: short && group?.hedged ? group.drift : null,
      })
    }
    for (const b of p.balances) {
      const total = Number(b.total)
      if (!Number.isFinite(total) || total <= 0) continue
      const cash = STABLECOINS.has(b.coin)
      const coin = cash ? b.coin : underlyingOf(b.coin)
      const value = balanceUsd(b, p.markets)
      const id = `${address}:spot:${b.coin}`
      const group = groups.get(coin)
      rows.push({
        id,
        address,
        venue: "Hyperliquid",
        kind: cash ? "cash" : "spot",
        coin,
        label: coin,
        size: total,
        valueUsd: value,
        deltaUsd: cash ? 0 : value,
        entryPx: null,
        markPx: cash ? null : (p.markets[coin]?.markPx ?? null),
        unrealizedPnlUsd: null,
        fundingHourlyPct: null,
        fundingAnnualPct: null,
        carryPerDayUsd: null,
        fundingSinceOpenUsd: null,
        liqPx: null,
        liqDistancePct: null,
        leverage: null,
        small: isSmallBalance(b, p.markets),
        hedged: (!cash && group?.hedged === true) || linked.has(id),
        driftPct: !cash && group?.hedged ? group.drift : null,
      })
    }
  }
  for (const m of predictions)
    rows.push({
      id: m.id,
      address: m.address,
      venue: "Polymarket",
      kind: "prediction",
      coin: m.outcome,
      label: m.title,
      size: m.shares,
      valueUsd: m.valueUsd,
      deltaUsd: 0,
      entryPx: null,
      markPx: null,
      unrealizedPnlUsd: m.pnlUsd,
      fundingHourlyPct: null,
      fundingAnnualPct: null,
      carryPerDayUsd: null,
      fundingSinceOpenUsd: null,
      liqPx: null,
      liqDistancePct: null,
      leverage: null,
      small: Math.abs(m.valueUsd) < SMALL_USD,
      hedged: false,
      driftPct: null,
    })
  return rows
}

// ---- Header figures ----

export type MarginTone = "healthy" | "drifting" | "breached"

export type Summary = {
  netWorthUsd: number | null
  spotNotionalUsd: number | null
  perpNotionalUsd: number | null
  netDeltaUsd: number | null
  netDeltaPct: number | null
  unrealizedPnlUsd: number | null
  unrealizedPnlPct: number | null
  // At current rates, and what was actually received in the last 24h (null without history).
  carryPerDayUsd: number | null
  carryAprPct: number | null
  funding24hUsd: number | null
  marginUsedUsd: number | null
  accountValueUsd: number | null
  withdrawableUsd: number | null
  marginUsedPct: number | null
  // 100 - used, clamped to 0..100.
  marginHealthPct: number | null
  marginTone: MarginTone | null
  // The margin figure is the portfolio margin ratio, not margin used over the perp account value.
  portfolioMargin: boolean
  // Spot balances with no price: left out of the exposure figures and stated beside them.
  unpricedCount: number
}

const DAY_MS = 24 * 3600 * 1000
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0)
const ratio = (a: number, b: number) => (b === 0 ? null : (a / b) * 100)

const NO_SUMMARY: Summary = {
  netWorthUsd: null,
  spotNotionalUsd: null,
  perpNotionalUsd: null,
  netDeltaUsd: null,
  netDeltaPct: null,
  unrealizedPnlUsd: null,
  unrealizedPnlPct: null,
  carryPerDayUsd: null,
  carryAprPct: null,
  funding24hUsd: null,
  marginUsedUsd: null,
  accountValueUsd: null,
  withdrawableUsd: null,
  marginUsedPct: null,
  marginHealthPct: null,
  marginTone: null,
  portfolioMargin: false,
  unpricedCount: 0,
}

// Every figure is null while a ticked wallet is missing: a partial sum would read as the whole book.
export function summaryOf(rows: PortfolioRow[], view: AggregatedPortfolio, history: History | null, now = Date.now()): Summary {
  const accountValue = view.accountValue === null ? null : Number(view.accountValue)
  const used = view.totalMarginUsed === null ? null : Number(view.totalMarginUsed)
  if (!view.complete || accountValue === null || used === null || !Number.isFinite(accountValue) || !Number.isFinite(used)) return NO_SUMMARY

  const perps = rows.filter((r) => r.kind === "long" || r.kind === "short")
  const unpriced = rows.filter((r) => r.kind === "spot" && r.valueUsd === null).length
  const value = (r: PortfolioRow) => r.valueUsd ?? 0
  const spotNotional = sum(rows.filter((r) => r.kind === "spot" || r.kind === "cash").map(value))
  const perpNotional = sum(perps.map(value))
  const netDelta = sum(rows.map((r) => r.deltaUsd ?? 0))
  const upnl = sum(perps.map((r) => r.unrealizedPnlUsd ?? 0))
  const netWorth = unpriced > 0 ? null : accountValue + spotNotional + sum(rows.filter((r) => r.kind === "prediction").map(value))
  const carry = perps.some((r) => r.carryPerDayUsd === null) ? null : sum(perps.map((r) => r.carryPerDayUsd ?? 0))
  // Under portfolio margin the perp account value is only the perp side of the collateral, so used / account reads ~100%.
  const pmr = view.portfolioMarginRatio
  const portfolioMargin = pmr !== null && Number.isFinite(pmr)
  const usedPct = portfolioMargin ? pmr * 100 : accountValue > 0 ? (used / accountValue) * 100 : null
  return {
    netWorthUsd: netWorth,
    spotNotionalUsd: spotNotional,
    perpNotionalUsd: perpNotional,
    netDeltaUsd: netDelta,
    netDeltaPct: ratio(netDelta, spotNotional + perpNotional),
    unrealizedPnlUsd: upnl,
    unrealizedPnlPct: ratio(upnl, perpNotional),
    carryPerDayUsd: carry,
    carryAprPct: carry === null || netWorth === null || netWorth <= 0 ? null : ((carry * 365) / netWorth) * 100,
    funding24hUsd: history === null ? null : sum(history.funding.filter((f) => f.time > now - DAY_MS && f.time <= now).map((f) => f.usd)),
    marginUsedUsd: used,
    accountValueUsd: accountValue,
    withdrawableUsd: view.withdrawable === null ? null : Number(view.withdrawable),
    marginUsedPct: usedPct,
    marginHealthPct: usedPct === null ? null : Math.min(100, Math.max(0, 100 - usedPct)),
    portfolioMargin,
    marginTone: usedPct === null ? null : usedPct < 50 ? "healthy" : usedPct <= 80 ? "drifting" : "breached",
    unpricedCount: unpriced,
  }
}

// ---- Hedge coverage per asset ----

export type Coverage = { coveragePct: number | null; netDeltaUsd: number }

// Short perp notional over what is long (spot plus long perp) in the same underlying, across the rows given.
export function coverageByAsset(rows: PortfolioRow[]): Map<string, Coverage> {
  const by = new Map<string, { long: number; short: number }>()
  for (const r of rows) {
    if (r.kind !== "spot" && r.kind !== "long" && r.kind !== "short") continue
    const e = by.get(r.coin) ?? { long: 0, short: 0 }
    if (r.kind === "short") e.short += r.valueUsd ?? 0
    else e.long += r.valueUsd ?? 0
    by.set(r.coin, e)
  }
  return new Map([...by].map(([coin, e]) => [coin, { coveragePct: ratio(e.short, e.long), netDeltaUsd: e.long - e.short }]))
}

// ---- Filters and sort ----

export type RowType = "all" | "spot" | "long" | "short" | "hedged"
export type RowFilters = { venues: Venue[]; query: string; type: RowType; showSmall: boolean }
export type SortKey = "notional" | "pnl" | "funding" | "delta"

export const DEFAULT_FILTERS: RowFilters = { venues: [], query: "", type: "all", showSmall: false }

export const isDefaultFilters = (f: RowFilters) => f.venues.length === 0 && f.query === "" && f.type === "all" && !f.showSmall

// An empty venue list means all. Filters change the lists only; the header figures come from every row.
export function applyRowFilters(rows: PortfolioRow[], f: RowFilters): PortfolioRow[] {
  const q = f.query.trim().toLowerCase()
  return rows.filter(
    (r) =>
      (f.venues.length === 0 || f.venues.includes(r.venue)) &&
      (q === "" || r.coin.toLowerCase().includes(q) || r.label.toLowerCase().includes(q)) &&
      (f.type === "all" || (f.type === "hedged" ? r.hedged : r.kind === f.type)) &&
      (f.showSmall || !r.small),
  )
}

const SORT_VALUE: Record<SortKey, (r: PortfolioRow) => number | null> = {
  notional: (r) => r.valueUsd,
  pnl: (r) => r.unrealizedPnlUsd,
  funding: (r) => r.fundingAnnualPct,
  delta: (r) => r.deltaUsd,
}
const SORT_ABS: Record<SortKey, boolean> = { notional: false, pnl: true, funding: false, delta: true }

// Largest first; rows without the number go last.
export function sortRows(rows: PortfolioRow[], key: SortKey): PortfolioRow[] {
  const v = (r: PortfolioRow) => {
    const x = SORT_VALUE[key](r)
    return x === null ? null : SORT_ABS[key] ? Math.abs(x) : x
  }
  return [...rows].sort((a, b) => {
    const [x, y] = [v(a), v(b)]
    return x === null ? (y === null ? 0 : 1) : y === null ? -1 : y - x
  })
}

// ---- Venue groups and the PnL / carry breakdown ----

export type VenueGroup = { venue: Venue; rows: PortfolioRow[]; notionalUsd: number; pnlUsd: number | null; carryPerDayUsd: number | null }

export function byVenue(rows: PortfolioRow[]): VenueGroup[] {
  return (["Hyperliquid", "Polymarket"] as const)
    .map((venue) => {
      const rs = rows.filter((r) => r.venue === venue)
      const perps = rs.filter((r) => r.kind === "long" || r.kind === "short")
      const withPnl = rs.filter((r) => r.unrealizedPnlUsd !== null)
      return {
        venue,
        rows: rs,
        notionalUsd: sum(rs.map((r) => r.valueUsd ?? 0)),
        pnlUsd: withPnl.length === 0 ? null : sum(withPnl.map((r) => r.unrealizedPnlUsd ?? 0)),
        carryPerDayUsd: perps.length === 0 ? null : sum(perps.map((r) => r.carryPerDayUsd ?? 0)),
      }
    })
    .filter((g) => g.rows.length > 0)
}

export type BreakdownBar = { key: string; pnlUsd: number; carryPerDayUsd: number }

// Perps only: they are the rows with a PnL and a funding carry. Largest absolute PnL first.
export function breakdownOf(rows: PortfolioRow[], by: "asset" | "venue"): BreakdownBar[] {
  const bars = new Map<string, BreakdownBar>()
  for (const r of rows) {
    if (r.kind !== "long" && r.kind !== "short") continue
    const key = by === "asset" ? r.coin : r.venue
    const bar = bars.get(key) ?? { key, pnlUsd: 0, carryPerDayUsd: 0 }
    bar.pnlUsd += r.unrealizedPnlUsd ?? 0
    bar.carryPerDayUsd += r.carryPerDayUsd ?? 0
    bars.set(key, bar)
  }
  return [...bars.values()].sort((a, b) => Math.abs(b.pnlUsd) - Math.abs(a.pnlUsd))
}

// ---- Hedge group status ----

export type GroupStatus = "healthy" | "drifting" | "breached"

// The one status of a hedge group, with the line that explains it. Breached = liquidation-distance alert,
// drifting = drift alert (and not breached), healthy = neither. null when neither input can be computed.
// A hedge whose liq price is unknown (cross margin) is still judged on drift.
export function groupStatus(g: HedgeGroup): { status: GroupStatus; reason: string } | null {
  if (isLiqAlert(g.liqDistance)) return { status: "breached", reason: `Near liquidation · ${Math.abs(g.liqDistance ?? 0).toFixed(0)}% away` }
  if (isDriftAlert(g.drift)) return { status: "drifting", reason: `${Math.abs(g.drift ?? 0).toFixed(0)}% ${(g.drift ?? 0) > 0 ? "under" : "over"}-hedged vs ${DRIFT_ALERT_PCT}% threshold` }
  if (g.drift === null && g.liqDistance === null) return null
  return { status: "healthy", reason: `Within ${DRIFT_ALERT_PCT}% drift threshold` }
}

export function legsText(g: HedgeGroup): string {
  const legs: string[] = []
  if (g.spot) legs.push(Number(g.spot.total) < 0 ? "borrowed spot" : "long spot")
  if (g.perp) legs.push(`${Number(g.perp.szi) < 0 ? "short" : "long"} perp`)
  return legs.join(" + ")
}
