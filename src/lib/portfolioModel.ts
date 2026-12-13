// Portfolio v2: positions as platform-typed items, filters, hedge links and the rule-based analysis.
// Pure. Only Hyperliquid is a live connector today, so only "Perps DEX" and "Spot DEX" can hold items; the other
// platform types are listed honestly with no connector yet.
import { isDriftAlert, driftPct, STABLECOINS, underlyingOf, annualizedFundingPct, groupLegs, type HedgeGroup, type Market } from "./hedge"
import { COVERAGE_MAX } from "./hedgePreview"
import type { Portfolio } from "./hyperliquid"
import type { MarketSignal } from "./signals/drop"

export type PlatformType = "perps" | "spot" | "lending" | "prediction" | "wallet"
export const PLATFORM_TYPES: PlatformType[] = ["perps", "spot", "lending", "prediction", "wallet"]
export const PLATFORM_LABEL: Record<PlatformType, string> = {
  perps: "Perps DEX",
  spot: "Spot DEX",
  lending: "Lending",
  prediction: "Prediction",
  wallet: "Wallet",
}

export type Item = {
  id: string
  address: string
  platform: PlatformType
  venue: string
  // The underlying (UETH spot is ETH).
  coin: string
  side: "long" | "short"
  // null when there is no price for it (a spot token without a perp market).
  valueUsd: number | null
  size: number
  fundingAnnualPct: number | null
}

const spotValue = (coin: string, total: number, markets: Record<string, Market>) =>
  STABLECOINS.has(coin) ? total : markets[underlyingOf(coin)] ? total * markets[underlyingOf(coin)].markPx : null

export function itemsOf(list: { address: string; portfolio: Portfolio }[]): Item[] {
  const out: Item[] = []
  for (const { address, portfolio: p } of list) {
    for (const x of p.positions) {
      const szi = Number(x.szi)
      if (!Number.isFinite(szi) || szi === 0) continue
      const m = p.markets[x.coin]
      out.push({
        id: `${address}:perp:${x.coin}`,
        address,
        platform: "perps",
        venue: "Hyperliquid",
        coin: x.coin,
        side: szi < 0 ? "short" : "long",
        valueUsd: Math.abs(Number(x.positionValue)),
        size: Math.abs(szi),
        fundingAnnualPct: m ? annualizedFundingPct(m.funding) : null,
      })
    }
    for (const b of p.balances) {
      const total = Number(b.total)
      if (!Number.isFinite(total) || total <= 0) continue
      out.push({
        id: `${address}:spot:${b.coin}`,
        address,
        platform: "spot",
        venue: "Hyperliquid",
        coin: STABLECOINS.has(b.coin) ? b.coin : underlyingOf(b.coin),
        side: "long",
        valueUsd: spotValue(b.coin, total, p.markets),
        size: total,
        fundingAnnualPct: null,
      })
    }
  }
  return out
}

export type Filters = { platforms: PlatformType[]; venues: string[] }

// An empty list means "all".
export const applyFilters = (items: Item[], f: Filters) =>
  items.filter((i) => (f.platforms.length === 0 || f.platforms.includes(i.platform)) && (f.venues.length === 0 || f.venues.includes(i.venue)))

export const totalUsd = (items: Item[]) => items.reduce((s, i) => s + (i.valueUsd ?? 0), 0)

export function byPlatform(items: Item[]): { platform: PlatformType; items: Item[]; totalUsd: number }[] {
  return PLATFORM_TYPES.map((platform) => {
    const xs = items.filter((i) => i.platform === platform).sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
    return { platform, items: xs, totalUsd: totalUsd(xs) }
  }).filter((g) => g.items.length > 0)
}

// ---- Hedge links: a spot position linked to a perp, or to a Polymarket market (preview only) ----

// coveragePct: the share of the spot value the user chose to hedge in the preview (absent = 100).
export type Link = { spotId: string; perpId: string; coveragePct?: number } | { spotId: string; market: MarketSignal }

export type LinkStats = { netUsd: number; driftPct: number | null; drifted: boolean }

// A spot long against a perp: net exposure is spot minus the short (a long perp adds to it). Drift is defined only
// against a short, as in the hedge groups.
export function linkStats(spot: Item, perp: Item, driftThreshold: number): LinkStats {
  const s = spot.valueUsd ?? 0
  const p = perp.valueUsd ?? 0
  const net = perp.side === "short" ? s - p : s + p
  const drift = perp.side === "short" && s > 0 ? driftPct(s, p) : null
  return { netUsd: net, driftPct: drift, drifted: isDriftAlert(drift, driftThreshold) }
}

// Links whose positions still exist, at most one per spot position (the latest wins).
export function cleanLinks(links: Link[], items: Item[]): Link[] {
  const ids = new Set(items.map((i) => i.id))
  const out = new Map<string, Link>()
  for (const l of links) {
    if (!ids.has(l.spotId)) continue
    if ("perpId" in l && !ids.has(l.perpId)) continue
    out.set(l.spotId, l)
  }
  return [...out.values()]
}

export function parseLinks(raw: string | null): Link[] {
  try {
    const x: unknown = JSON.parse(raw ?? "[]")
    if (!Array.isArray(x)) return []
    return x.flatMap((l): Link[] => {
      if (typeof l !== "object" || l === null || typeof l.spotId !== "string") return []
      if (typeof l.perpId === "string") {
        const c: unknown = l.coveragePct
        return [typeof c === "number" && c >= 0 && c <= COVERAGE_MAX ? { spotId: l.spotId, perpId: l.perpId, coveragePct: c } : { spotId: l.spotId, perpId: l.perpId }]
      }
      const m = l.market
      return typeof m === "object" && m !== null && typeof m.question === "string" && typeof m.outcome === "string" && typeof m.price === "number" ? [l as Link] : []
    })
  } catch {
    return []
  }
}

// ---- The rule-based analysis behind "Analyse portfolio" ----

export type Finding = { id: "concentration" | "unhedged" | "drift" | "funding"; title: string; text: string; tone: "ok" | "warn" }
export type Analysis = { findings: Finding[]; drifted: { address: string; group: HedgeGroup }[] }

const usd = (x: number) => `$${Math.round(x).toLocaleString("en-US")}`

export function analysePortfolio(items: Item[], list: { address: string; portfolio: Portfolio }[], driftThreshold: number): Analysis {
  const findings: Finding[] = []
  const total = totalUsd(items.filter((i) => !STABLECOINS.has(i.coin)))
  const byCoin = new Map<string, number>()
  for (const i of items) if (!STABLECOINS.has(i.coin)) byCoin.set(i.coin, (byCoin.get(i.coin) ?? 0) + (i.valueUsd ?? 0))
  const [topCoin, topUsd] = [...byCoin].sort((a, b) => b[1] - a[1])[0] ?? ["", 0]
  if (total > 0) {
    const share = (topUsd / total) * 100
    findings.push({
      id: "concentration",
      title: "Concentration",
      text: `${topCoin} is ${Math.round(share)}% of your non-stable exposure (${usd(topUsd)} of ${usd(total)}).`,
      tone: share > 50 ? "warn" : "ok",
    })
  }
  const owned = list.flatMap(({ address, portfolio: p }) => groupLegs(p.positions, p.balances, p.markets).map((group) => ({ address, group })))
  const groups = owned.map((o) => o.group)
  const hedged = groups.filter((g) => g.hedged)
  const gap = hedged.reduce((s, g) => s + Math.abs((g.spotNotional ?? 0) - g.perpShortNotional), 0)
  const naked = groups.filter((g) => !g.hedged)
  const nakedUsd = naked.reduce((s, g) => s + (g.spotNotional ?? 0) + (g.perp && Number(g.perp.szi) > 0 ? Math.abs(Number(g.perp.positionValue)) : 0), 0)
  findings.push({
    id: "unhedged",
    title: "Unhedged exposure",
    text:
      gap + nakedUsd < 1
        ? "Every long is offset by a short."
        : `${usd(gap)} left open inside your hedges${nakedUsd >= 1 ? `, plus ${usd(nakedUsd)} with no hedge at all (${naked.length > 6 ? `${naked.slice(0, 5).map((g) => g.underlying).join(", ")} and ${naked.length - 5} more` : naked.map((g) => g.underlying).join(", ")})` : ""}.`,
    tone: gap + nakedUsd >= 1 ? "warn" : "ok",
  })
  const drifted = owned
    .filter((o) => o.group.hedged && isDriftAlert(o.group.drift, driftThreshold))
    .sort((a, b) => Math.abs(b.group.drift!) - Math.abs(a.group.drift!))
  findings.push({
    id: "drift",
    title: "Drift",
    text: drifted.length
      ? `${drifted.map(({ group: g }) => `${g.underlying} ${g.drift! > 0 ? "+" : ""}${g.drift!.toFixed(2)}%`).join(", ")} past your ${driftThreshold}% threshold.`
      : `All ${hedged.length} hedge ${hedged.length === 1 ? "group is" : "groups are"} within ${driftThreshold}%.`,
    tone: drifted.length ? "warn" : "ok",
  })
  // Shorts receive positive funding, longs pay it.
  const perYear = items
    .filter((i) => i.platform === "perps" && i.fundingAnnualPct !== null)
    .reduce((s, i) => s + ((i.side === "short" ? 1 : -1) * i.fundingAnnualPct! * (i.valueUsd ?? 0)) / 100, 0)
  findings.push({
    id: "funding",
    title: "Funding",
    text: `At current rates your perps ${perYear >= 0 ? "earn" : "cost"} about ${usd(Math.abs(perYear))} a year.`,
    tone: perYear >= 0 ? "ok" : "warn",
  })
  return { findings, drifted }
}

// "Auto-link": pairs each spot holding with a short perp on the same coin in the same wallet when the two are within
// 2x of each other (a $2 dust balance is not a hedge for a $60k short). Holdings and perps left without a partner
// are the unhedged exposure; stablecoins never are.
export function autoPairs(items: Item[]): { pairs: { spotId: string; perpId: string }[]; unpaired: Item[] } {
  const pairs: { spotId: string; perpId: string }[] = []
  const used = new Set<string>()
  for (const spot of items.filter((i) => i.platform === "spot")) {
    const perp = items.find((i) => i.platform === "perps" && i.side === "short" && i.coin === spot.coin && i.address === spot.address && !used.has(i.id))
    const a = spot.valueUsd ?? 0
    const b = perp?.valueUsd ?? 0
    if (!perp || !(Math.min(a, b) >= Math.max(a, b) / 2)) continue
    used.add(spot.id).add(perp.id)
    pairs.push({ spotId: spot.id, perpId: perp.id })
  }
  return { pairs, unpaired: items.filter((i) => !used.has(i.id) && (i.valueUsd ?? 0) > 0 && !STABLECOINS.has(i.coin)) }
}
