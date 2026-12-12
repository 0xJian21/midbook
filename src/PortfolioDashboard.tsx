import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { DetailSheet, InlineDetail } from "@/PositionDetail"
import { Card, CoinMark } from "@/PortfolioSections"
import type { AggregatedPortfolio } from "@/lib/aggregate"
import { compactMoney, dash, money, pct, shortAddress, signedMoney, signedUsd, toneOf, unsignedPct } from "@/lib/format"
import { formatPrice } from "@/lib/hedge"
import type { History, Range } from "@/lib/history"
import {
  applyRowFilters,
  breakdownOf,
  byVenue,
  coverageByAsset,
  DEFAULT_FILTERS,
  isDefaultFilters,
  sortRows,
  type BreakdownBar,
  type Coverage,
  type PortfolioRow,
  type RowFilters,
  type RowType,
  type SortKey,
  type Summary,
  type Venue,
  type VenueGroup,
} from "@/lib/portfolioRows"
import { useIsWide } from "@/lib/useIsWide"

const MARGIN_TONE = { healthy: "bg-status-healthy", drifting: "bg-status-drifting", breached: "bg-status-breached" } as const
const MARGIN_WORD = { healthy: "Healthy", drifting: "Drifting", breached: "Breached" } as const

function Tile({ label, testId, value, sub, children }: { label: string; testId: string; value: React.ReactNode; sub: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5 rounded-2xl border border-raised bg-panel/50 p-3.5" data-testid={testId}>
      <dt className="text-[11px] tracking-wider text-snapshot-label uppercase">{label}</dt>
      <dd className="space-y-1.5">
        <p className="font-figure text-lg font-medium break-words text-snapshot-text">{value}</p>
        {children}
        <p className="text-xs break-words text-muted-foreground">{sub}</p>
      </dd>
    </div>
  )
}

const per = (a: number | null, b: number | null) => (a === null || b === null || a + b === 0 ? null : (a / (a + b)) * 100)

// The six figures above the positions. Every figure is a dash while a ticked wallet is missing.
export function PortfolioSummary({ summary: s, pending }: { summary: Summary; pending: boolean }) {
  if (pending)
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" data-testid="pf-summary-loading" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-raised/30" />
        ))}
      </div>
    )
  const spotShare = per(s.spotNotionalUsd, s.perpNotionalUsd)
  const bias = s.netDeltaPct === null ? null : Math.abs(s.netDeltaPct) < 1 ? "neutral" : s.netDeltaPct > 0 ? "net long" : "net short"
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" data-testid="pf-summary">
      <Tile
        label="Net worth"
        testId="pf-net-worth"
        value={money(s.netWorthUsd)}
        sub={s.unpricedCount > 0 ? `${s.unpricedCount} unpriced ${s.unpricedCount === 1 ? "balance" : "balances"} not valued` : "Perp equity + spot + predictions"}
      />
      <Tile
        label="Spot vs Perp"
        testId="pf-spot-perp"
        value={spotShare === null ? dash : `${Math.round(spotShare)}% / ${Math.round(100 - spotShare)}%`}
        sub={`Spot ${compactMoney(s.spotNotionalUsd)} · Perp ${compactMoney(s.perpNotionalUsd)}`}
      >
        {spotShare !== null && (
          <div className="flex h-2 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Spot ${spotShare.toFixed(0)}%, perp ${(100 - spotShare).toFixed(0)}%`}>
            <span className="h-full bg-accent" style={{ width: `${spotShare}%` }} />
            <span className="h-full bg-[#c6d96b]" style={{ width: `${100 - spotShare}%` }} />
          </div>
        )}
      </Tile>
      <Tile
        label="Net delta"
        testId="pf-net-delta"
        value={signedMoney(s.netDeltaUsd)}
        sub={s.netDeltaPct === null ? "Not available" : `${unsignedPct(Math.abs(s.netDeltaPct), 1)} of gross exposure · ${bias}`}
      />
      <Tile
        label="Unrealized PnL"
        testId="pf-upnl"
        value={<span className={toneOf(s.unrealizedPnlUsd)}>{signedMoney(s.unrealizedPnlUsd)}</span>}
        sub={s.unrealizedPnlPct === null ? "No perp notional" : `${pct(s.unrealizedPnlPct)} of perp notional`}
      />
      <Tile
        label="Funding run-rate"
        testId="pf-carry"
        value={
          <span className={toneOf(s.carryPerDayUsd)}>
            {signedMoney(s.carryPerDayUsd)}
            {s.carryPerDayUsd !== null && "/day"}
          </span>
        }
        sub={`APR ${s.carryAprPct === null ? dash : pct(s.carryAprPct)} · 24h realized ${signedMoney(s.funding24hUsd)}`}
      />
      <Tile
        label="Margin"
        testId="pf-margin"
        value={
          s.marginUsedPct === null || s.marginTone === null ? (
            dash
          ) : (
            <>
              {unsignedPct(s.marginUsedPct, 1)} used <span className="block font-sans text-xs text-muted-foreground">{MARGIN_WORD[s.marginTone]}</span>
            </>
          )
        }
        sub={`Used ${compactMoney(s.marginUsedUsd)} of ${compactMoney(s.accountValueUsd)} · Withdrawable ${compactMoney(s.withdrawableUsd)}`}
      >
        {s.marginUsedPct !== null && s.marginTone !== null && (
          <div className="h-2 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Margin used ${s.marginUsedPct.toFixed(1)}%`}>
            <span className={`block h-full ${MARGIN_TONE[s.marginTone]}`} style={{ width: `${Math.min(100, s.marginUsedPct)}%` }} />
          </div>
        )}
      </Tile>
    </dl>
  )
}

const TYPES: { id: RowType; label: string }[] = [
  { id: "all", label: "All" },
  { id: "spot", label: "Spot" },
  { id: "long", label: "Long perp" },
  { id: "short", label: "Short perp" },
  { id: "hedged", label: "Hedged" },
]
const SORTS: { id: SortKey; label: string }[] = [
  { id: "notional", label: "Notional" },
  { id: "pnl", label: "PnL" },
  { id: "funding", label: "Funding APR" },
  { id: "delta", label: "Delta" },
]
const pill = (on: boolean) =>
  `shrink-0 rounded-md px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? "bg-raised text-foreground" : "text-muted-foreground hover:text-foreground"}`

const KIND_LABEL = { spot: "Spot", long: "Long", short: "Short", cash: "Cash", prediction: "Prediction" } as const

export function PortfolioDashboard({
  rows,
  view,
  history,
  range,
  predictionsFailed,
  names,
}: {
  rows: PortfolioRow[]
  view: AggregatedPortfolio
  history: History | null
  range: Range
  predictionsFailed: boolean
  // Display name per lower-case address.
  names: Record<string, string>
}) {
  const [filters, setFilters] = useState<RowFilters>(DEFAULT_FILTERS)
  const [sort, setSort] = useState<SortKey>("notional")
  const [by, setBy] = useState<"asset" | "venue">("asset")
  const [collapsed, setCollapsed] = useState<Venue[]>([])
  const [open, setOpen] = useState<{ id: string; trigger: HTMLElement } | null>(null)
  const wide = useIsWide()
  const set = (patch: Partial<RowFilters>) => setFilters((f) => ({ ...f, ...patch }))

  const coverage = coverageByAsset(rows)
  const shown = sortRows(applyRowFilters(rows, filters), sort)
  const hiddenSmall = filters.showSmall ? 0 : applyRowFilters(rows, { ...filters, showSmall: true }).length - shown.length
  const venues = byVenue(rows)
  const wallets = new Set(rows.filter((r) => r.venue === "Hyperliquid").map((r) => r.address)).size
  const totalUsd = venues.reduce((s, g) => s + g.notionalUsd, 0)
  const openRow = open === null ? undefined : shown.find((r) => r.id === open.id)
  const close = () => {
    open?.trigger.focus()
    setOpen(null)
  }
  const toggle = (id: string, trigger: HTMLElement) => setOpen((o) => (o?.id === id ? null : { id, trigger }))
  const reset = () => setFilters(DEFAULT_FILTERS)

  return (
    <div className="space-y-5">
      {!view.complete && (
        <p className="text-sm text-muted-foreground" data-testid="partial-note">
          Totals show {dash} until every ticked wallet has loaded ({view.contributing.length} of {view.contributing.length + view.missing.length} loaded).
        </p>
      )}
      <section className="space-y-3 rounded-2xl border border-raised bg-panel/50 p-3 sm:p-4" aria-label="Filters" data-testid="pf-filters">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Input
            aria-label="Search asset"
            placeholder="Search asset"
            value={filters.query}
            onChange={(e) => set({ query: e.target.value })}
            onKeyDown={(e) => e.key === "Escape" && set({ query: "" })}
            className="w-full sm:w-56"
            data-testid="pf-search"
          />
          <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-background/60 p-0.5" role="group" aria-label="Venue">
            <button type="button" aria-pressed={filters.venues.length === 0} onClick={() => set({ venues: [] })} className={pill(filters.venues.length === 0)} data-testid="pf-venue-All">
              All
            </button>
            {venues.map((g) => {
              const on = filters.venues.includes(g.venue)
              return (
                <button
                  key={g.venue}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ venues: on ? filters.venues.filter((v) => v !== g.venue) : [...filters.venues, g.venue] })}
                  className={pill(on)}
                  data-testid={`pf-venue-${g.venue}`}
                >
                  {g.venue}
                </button>
              )
            })}
          </div>
          <div className="flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-background/60 p-0.5" role="group" aria-label="Type">
            {TYPES.map((t) => (
              <button key={t.id} type="button" aria-pressed={filters.type === t.id} onClick={() => set({ type: t.id })} className={pill(filters.type === t.id)} data-testid={`pf-type-${t.id}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <label className="flex items-center gap-2 text-muted-foreground">
            Sort
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-ring"
              data-testid="pf-sort"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-muted-foreground">
            <Checkbox checked={!filters.showSmall} onCheckedChange={(c) => set({ showSmall: c !== true })} data-testid="pf-hide-small" />
            Hide small balances{!filters.showSmall && hiddenSmall > 0 && ` (${hiddenSmall} hidden)`}
          </label>
          <span className="text-muted-foreground" data-testid="pf-count" aria-live="polite">
            Showing {shown.length} of {rows.length}
          </span>
          {!isDefaultFilters(filters) && (
            <button type="button" onClick={reset} className="text-accent underline-offset-2 hover:underline" data-testid="pf-reset">
              Reset
            </button>
          )}
        </div>
      </section>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No positions loaded.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="pf-empty">
          No positions match these filters.{" "}
          <button type="button" onClick={reset} className="text-accent underline-offset-2 hover:underline">
            Reset
          </button>
        </p>
      ) : (
        venues
          .filter((g) => shown.some((r) => r.venue === g.venue))
          .map((g) => (
            <VenueCard
              key={g.venue}
              group={g}
              shown={shown.filter((r) => r.venue === g.venue)}
              share={totalUsd > 0 ? (g.notionalUsd / totalUsd) * 100 : 0}
              expanded={!collapsed.includes(g.venue)}
              onToggle={() => setCollapsed((c) => (c.includes(g.venue) ? c.filter((v) => v !== g.venue) : [...c, g.venue]))}
              coverage={coverage}
              showWallet={wallets > 1}
              complete={view.complete}
              names={names}
              openId={open?.id ?? null}
              onRow={toggle}
              detail={(row) => (wide ? <InlineDetail row={row} coverage={coverage.get(row.coin)} history={history} range={range} /> : null)}
              failed={g.venue === "Polymarket" && predictionsFailed}
            />
          ))
      )}
      {rows.length > 0 && predictionsFailed && !venues.some((g) => g.venue === "Polymarket") && (
        <p className="text-sm text-muted-foreground">Polymarket did not answer. Try again in a minute.</p>
      )}
      {!wide && openRow && openRow.kind !== "prediction" && (
        <DetailSheet row={openRow} coverage={coverage.get(openRow.coin)} history={history} range={range} onClose={close} />
      )}
      <PnlBreakdown rows={rows} by={by} onBy={setBy} complete={view.complete} />
    </div>
  )
}

const GRID_8 = "md:grid-cols-[minmax(12rem,1.8fr)_0.9fr_1fr_1.6fr_1fr_1fr_0.9fr_0.9fr]"
const GRID_9 = "md:grid-cols-[minmax(12rem,1.8fr)_0.9fr_1fr_1.6fr_1fr_1fr_0.9fr_1fr_0.9fr]"

function VenueCard({
  group,
  shown,
  share,
  expanded,
  onToggle,
  coverage,
  showWallet,
  complete,
  names,
  openId,
  onRow,
  detail,
  failed,
}: {
  group: VenueGroup
  shown: PortfolioRow[]
  share: number
  expanded: boolean
  onToggle: () => void
  coverage: Map<string, Coverage>
  showWallet: boolean
  // False while a ticked wallet is missing: the subtotals would be partial sums.
  complete: boolean
  names: Record<string, string>
  openId: string | null
  onRow: (id: string, trigger: HTMLElement) => void
  detail: (row: PortfolioRow) => React.ReactNode
  failed: boolean
}) {
  const hl = group.venue === "Hyperliquid"
  const grid = showWallet ? GRID_9 : GRID_8
  return (
    <section className="min-w-0 rounded-2xl border border-raised bg-panel/50" aria-label={group.venue} data-testid={`pf-group-${group.venue}`}>
      <h2>
        <button type="button" aria-expanded={expanded} onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5">
          <span className="flex items-center gap-2.5 text-base font-semibold">
            <BrandMark id={group.venue.toLowerCase()} className="size-6 rounded-md" />
            {group.venue}
            <span className="text-sm font-normal text-muted-foreground">
              {group.rows.length} {group.rows.length === 1 ? "position" : "positions"}
            </span>
          </span>
          <span className="order-last flex h-1.5 w-full overflow-hidden rounded-full bg-raised md:order-none md:w-40" role="img" aria-label={`${share.toFixed(0)}% of the portfolio`}>
            <span className="h-full bg-accent" style={{ width: `${share}%` }} />
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-x-4 font-figure text-sm">
            <span>{money(complete ? group.notionalUsd : null)}</span>
            <span className={toneOf(complete ? group.pnlUsd : null)}>{signedMoney(complete ? group.pnlUsd : null)} uPnL</span>
            {hl && <span className={toneOf(complete ? group.carryPerDayUsd : null)}>{complete && group.carryPerDayUsd !== null ? `${signedUsd(group.carryPerDayUsd)}/day` : dash}</span>}
            <ChevronDown className={`size-4 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
          </span>
        </button>
      </h2>
      {expanded && (
        <div className="border-t border-raised">
          {failed && <p className="px-4 py-2 text-sm text-muted-foreground sm:px-5">Polymarket did not answer. Try again in a minute.</p>}
          {hl && (
            <div className={`hidden gap-3 px-4 py-2 text-xs text-muted-foreground md:grid sm:px-5 ${grid}`} aria-hidden="true">
              <span>Asset</span>
              <span className="text-right">Size</span>
              <span className="text-right">Value</span>
              <span className="text-right">Entry → mark</span>
              <span className="text-right">uPnL</span>
              <span className="text-right">Funding APR</span>
              <span className="text-right">Liq. distance</span>
              {showWallet && <span>Wallet</span>}
              <span className="text-right">Coverage</span>
            </div>
          )}
          <ul className="divide-y divide-border">
            {shown.map((r) => (
              <li key={r.id}>
                {r.kind === "prediction" ? (
                  <PredictionRow row={r} />
                ) : (
                  <>
                    <HoldingRow row={r} grid={grid} open={openId === r.id} onClick={onRow} coverage={coverage.get(r.coin)} wallet={showWallet ? (names[r.address.toLowerCase()] ?? shortAddress(r.address)) : null} />
                    {openId === r.id && detail(r)}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function HoldingRow({ row: r, grid, open, onClick, coverage, wallet }: { row: PortfolioRow; grid: string; open: boolean; onClick: (id: string, trigger: HTMLElement) => void; coverage: Coverage | undefined; wallet: string | null }) {
  const perp = r.kind === "long" || r.kind === "short"
  const rate = r.fundingAnnualPct === null || r.carryPerDayUsd === null ? null : `${pct(r.fundingAnnualPct, 1)} ${r.carryPerDayUsd >= 0 ? "receive" : "pay"}`
  const liq = r.liqDistancePct === null ? dash : pct(r.liqDistancePct, 1)
  const cell = "hidden text-right font-figure text-sm md:block"
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={(e) => onClick(r.id, e.currentTarget)}
      className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left outline-none hover:bg-raised/30 focus-visible:ring-2 focus-visible:ring-ring sm:px-5 md:gap-3 ${grid}`}
      data-testid={`pf-row-${r.id}`}
    >
      <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <CoinMark coin={r.coin} className="size-7" />
        <span className="font-medium">{r.coin}</span>
        <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] text-muted-foreground">{KIND_LABEL[r.kind]}</span>
        {r.hedged && <span className="rounded-full bg-status-healthy/15 px-2 py-0.5 text-[11px] text-status-healthy">Hedged</span>}
      </span>
      <span className={cell}>{r.size.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>
      <span className="text-right font-figure text-sm">{money(r.valueUsd)}</span>
      <span className={cell}>{perp && r.entryPx !== null && r.markPx !== null ? `${formatPrice(r.entryPx)} → ${formatPrice(r.markPx)}` : dash}</span>
      <span className={`${cell} ${toneOf(r.unrealizedPnlUsd)}`}>{perp ? signedMoney(r.unrealizedPnlUsd) : dash}</span>
      <span className={cell}>{perp ? (rate ?? dash) : dash}</span>
      <span className={cell}>{perp ? liq : dash}</span>
      {wallet !== null && <span className="hidden truncate text-sm md:block">{wallet}</span>}
      <span className={cell}>{r.kind === "cash" || coverage?.coveragePct == null ? dash : unsignedPct(coverage.coveragePct, 0)}</span>
      {perp && (
        <span className="col-span-2 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground md:hidden">
          <span>
            uPnL <span className={`font-figure ${toneOf(r.unrealizedPnlUsd)}`}>{signedMoney(r.unrealizedPnlUsd)}</span>
          </span>
          <span>
            Funding <span className="font-figure">{rate ?? dash}</span>
          </span>
          <span>
            Liq <span className="font-figure">{liq}</span>
          </span>
        </span>
      )}
    </button>
  )
}

// A prediction is read-only here: no detail and no hedge button.
function PredictionRow({ row: r }: { row: PortfolioRow }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 sm:px-5" data-testid={`pf-row-${r.id}`}>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-1">{r.label}</span>
        <span className="text-xs text-muted-foreground">
          {r.coin} · {r.size.toFixed(1)} shares
        </span>
      </span>
      <span className="text-right font-figure text-sm">
        {money(r.valueUsd)}
        <span className={`block text-xs ${toneOf(r.unrealizedPnlUsd)}`}>{signedMoney(r.unrealizedPnlUsd)}</span>
      </span>
    </div>
  )
}

// Diverging bars on a zero baseline, one scale per column: PnL is dollars, carry is dollars a day.
function Diverging({ value, max, label }: { value: number; max: number; label: string }) {
  const w = max === 0 ? 0 : (Math.abs(value) / max) * 50
  return (
    <span className="relative block h-3" role="img" aria-label={label}>
      <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
      <span
        className={`absolute inset-y-0.5 rounded-sm ${value >= 0 ? "bg-status-healthy" : "bg-status-breached"}`}
        style={{ width: `${w}%`, left: value >= 0 ? "50%" : `${50 - w}%` }}
      />
    </span>
  )
}

function PnlBreakdown({ rows, by, onBy, complete }: { rows: PortfolioRow[]; by: "asset" | "venue"; onBy: (b: "asset" | "venue") => void; complete: boolean }) {
  const bars: BreakdownBar[] = breakdownOf(rows, by)
  const pnl = bars.reduce((s, b) => s + b.pnlUsd, 0)
  const carry = bars.reduce((s, b) => s + b.carryPerDayUsd, 0)
  const maxPnl = Math.max(0, ...bars.map((b) => Math.abs(b.pnlUsd)))
  const maxCarry = Math.max(0, ...bars.map((b) => Math.abs(b.carryPerDayUsd)))
  return (
    <Card
      title="Funding and PnL"
      testId="pf-breakdown"
      aside={
        <div className="flex gap-0.5 rounded-lg bg-background/60 p-0.5 text-xs" role="group" aria-label="Break down by">
          {(["asset", "venue"] as const).map((b) => (
            <button key={b} type="button" aria-pressed={by === b} onClick={() => onBy(b)} className={pill(by === b)} data-testid={`pf-bd-${b}`}>
              By {b}
            </button>
          ))}
        </div>
      }
    >
      {bars.length === 0 ? (
        <p className="text-sm text-muted-foreground">No perp positions to break down.</p>
      ) : (
        <>
          <p className="text-sm">
            Net carry at current rates: <span className={`font-figure ${toneOf(complete ? carry : null)}`}>{complete ? `${signedUsd(carry)}/day` : dash}</span> · Unrealized PnL:{" "}
            <span className={`font-figure ${toneOf(complete ? pnl : null)}`}>{complete ? signedUsd(pnl) : dash}</span>
          </p>
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-xs sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)]">
            <span />
            <span className="text-muted-foreground">Unrealized PnL</span>
            <span className="text-muted-foreground">Carry per day</span>
            {bars.map((b) => (
              <BarRow key={b.key} bar={b} maxPnl={maxPnl} maxCarry={maxCarry} />
            ))}
          </div>
          <table className="sr-only">
            <caption>Unrealized PnL and funding carry by {by}</caption>
            <thead>
              <tr>
                <th>{by === "asset" ? "Asset" : "Venue"}</th>
                <th>Unrealized PnL</th>
                <th>Carry per day</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((b) => (
                <tr key={b.key}>
                  <td>{b.key}</td>
                  <td>{signedUsd(b.pnlUsd)}</td>
                  <td>{signedUsd(b.carryPerDayUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Card>
  )
}

function BarRow({ bar: b, maxPnl, maxCarry }: { bar: BreakdownBar; maxPnl: number; maxCarry: number }) {
  return (
    <>
      <span className="truncate font-medium">{b.key}</span>
      <span className="min-w-0 space-y-0.5">
        <Diverging value={b.pnlUsd} max={maxPnl} label={`${b.key} unrealized PnL ${signedUsd(b.pnlUsd)}`} />
        <span className={`block font-figure ${toneOf(b.pnlUsd)}`}>{signedUsd(b.pnlUsd)}</span>
      </span>
      <span className="min-w-0 space-y-0.5">
        <Diverging value={b.carryPerDayUsd} max={maxCarry} label={`${b.key} carry ${signedUsd(b.carryPerDayUsd)} per day`} />
        <span className={`block font-figure ${toneOf(b.carryPerDayUsd)}`}>{signedUsd(b.carryPerDayUsd)}</span>
      </span>
    </>
  )
}
