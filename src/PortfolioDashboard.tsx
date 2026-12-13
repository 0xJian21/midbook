import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { HedgeGroups } from "@/HedgeGroups"
import { DetailSheet, InlineDetail } from "@/PositionDetail"
import { PositionsToolbar, type Segment } from "@/PositionsToolbar"
import { TokenIcon } from "@/TokenIcon"
import type { AggregatedPortfolio } from "@/lib/aggregate"
import type { DataSource } from "@/lib/demo"
import type { OnDraftEvent } from "@/lib/draft"
import { postDraftEvent } from "@/lib/audit/postEvent"
import { dash, money, pct, shortAddress, signedMoney, signedUsd, unsignedPct } from "@/lib/format"
import { formatPrice, groupLegs } from "@/lib/hedge"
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
  type SortKey,
  type VenueGroup,
} from "@/lib/portfolioRows"
import { useIsWide } from "@/lib/useIsWide"

type Account = { accountValue: string; totalMarginUsed: string }
export type HedgeProps = { account: Account; source: DataSource; scope: string; onDraftEvent?: OnDraftEvent }

// One view at a time: toolbar, the selected segment (hedge groups, all legs or predictions), then Carry and PnL.
export function PortfolioDashboard({
  rows,
  view,
  history,
  range,
  predictionsFailed,
  names,
  hedge,
}: {
  rows: PortfolioRow[]
  view: AggregatedPortfolio
  history: History | null
  range: Range
  predictionsFailed: boolean
  // Display name per lower-case address.
  names: Record<string, string>
  // Null until every ticked wallet has loaded: hedge groups need the account figures.
  hedge: HedgeProps | null
}) {
  const [segment, setSegment] = useState<Segment>("groups")
  const [filters, setFilters] = useState<RowFilters>(DEFAULT_FILTERS)
  const [sort, setSort] = useState<SortKey>("notional")
  const [by, setBy] = useState<"asset" | "venue">("asset")
  const [open, setOpen] = useState<{ id: string; trigger: HTMLElement } | null>(null)
  const wide = useIsWide()
  const set = (patch: Partial<RowFilters>) => setFilters((f) => ({ ...f, ...patch }))

  const coverage = coverageByAsset(rows)
  const shown = sortRows(applyRowFilters(rows, filters), sort)
  const hiddenSmall = filters.showSmall ? 0 : applyRowFilters(rows, { ...filters, showSmall: true }).length - shown.length
  const venues = byVenue(rows)
  const wallets = new Set(rows.filter((r) => r.venue === "Hyperliquid").map((r) => r.address)).size
  const totalUsd = venues.reduce((s, g) => s + g.notionalUsd, 0)
  const legs = shown.filter((r) => r.venue === "Hyperliquid")
  const predictions = shown.filter((r) => r.venue === "Polymarket")
  const order = [...new Set(shown.map((r) => r.coin))]
  const allGroups = groupLegs(view.positions, view.balances, view.markets)
  const groups = order.flatMap((c) => allGroups.filter((g) => g.underlying === c))
  const openRow = open === null ? undefined : legs.find((r) => r.id === open.id)
  const close = () => {
    open?.trigger.focus()
    setOpen(null)
  }
  const toggle = (id: string, trigger: HTMLElement) => setOpen((o) => (o?.id === id ? null : { id, trigger }))
  const reset = () => setFilters(DEFAULT_FILTERS)
  const filtered = !isDefaultFilters(filters)

  const none = (what: string) => (
    <p className="card p-4 text-body text-muted-foreground md:p-6" data-testid="pf-empty">
      {what}{" "}
      {filtered && (
        <button type="button" onClick={reset} className="text-accent underline-offset-2 hover:underline">
          Clear filters
        </button>
      )}
    </p>
  )

  return (
    <div className="space-y-4">
      {!view.complete && (
        <p className="text-body text-muted-foreground" data-testid="partial-note">
          Totals show {dash} until every ticked wallet has loaded ({view.contributing.length} of {view.contributing.length + view.missing.length} loaded).
        </p>
      )}
      <PositionsToolbar
        segment={segment}
        onSegment={setSegment}
        filters={filters}
        onFilters={set}
        sort={sort}
        onSort={setSort}
        venues={venues.map((g) => g.venue)}
        hiddenSmall={hiddenSmall}
        count={filtered ? { shown: shown.length, total: rows.length } : null}
        onReset={reset}
      />
      {segment === "groups" &&
        (hedge === null ? (
          <p className="card p-4 text-body text-muted-foreground md:p-6">Hedge groups appear once every ticked wallet has loaded.</p>
        ) : groups.length === 0 ? (
          none("No hedge groups to show.")
        ) : (
          <HedgeGroups
            key={hedge.scope}
            groups={groups}
            rows={rows}
            coverage={coverage}
            history={history}
            range={range}
            account={hedge.account}
            source={hedge.source}
            scope={hedge.scope}
            onDraftEvent={hedge.onDraftEvent ?? ((e) => void postDraftEvent(e, hedge.source === "demo" ? "demo" : "live"))}
          />
        ))}
      {segment === "legs" &&
        (legs.length === 0
          ? none(rows.some((r) => r.venue === "Hyperliquid") ? "No legs match these filters." : "No Hyperliquid legs loaded.")
          : venues
              .filter((g) => g.venue === "Hyperliquid")
              .map((g) => (
                <VenueCard
                  key={g.venue}
                  group={g}
                  shown={legs}
                  share={totalUsd > 0 ? (g.notionalUsd / totalUsd) * 100 : 0}
                  coverage={coverage}
                  showWallet={wallets > 1}
                  complete={view.complete}
                  names={names}
                  openId={open?.id ?? null}
                  onRow={toggle}
                  detail={(row) => (wide ? <InlineDetail row={row} coverage={coverage.get(row.coin)} history={history} range={range} /> : null)}
                />
              )))}
      {segment === "predictions" &&
        (predictionsFailed && predictions.length === 0 ? (
          none("Polymarket did not answer. Try again in a minute.")
        ) : predictions.length === 0 ? (
          none("No Polymarket positions in these wallets.")
        ) : (
          <PredictionsCard rows={predictions} failed={predictionsFailed} />
        ))}
      {!wide && segment === "legs" && openRow && openRow.kind !== "prediction" && (
        <DetailSheet row={openRow} coverage={coverage.get(openRow.coin)} history={history} range={range} onClose={close} />
      )}
      <PnlBreakdown rows={rows} by={by} onBy={setBy} complete={view.complete} />
    </div>
  )
}

const GRID_8 = "lg:grid-cols-[minmax(9rem,1.8fr)_0.9fr_1fr_1.6fr_1fr_1fr_0.9fr_0.9fr]"
const GRID_9 = "lg:grid-cols-[minmax(9rem,1.8fr)_0.9fr_1fr_1.6fr_1fr_1fr_0.9fr_1fr_0.9fr]"

const KIND_LABEL = { spot: "Spot", long: "Long", short: "Short", cash: "Cash", prediction: "Prediction" } as const

function VenueCard({
  group,
  shown,
  share,
  coverage,
  showWallet,
  complete,
  names,
  openId,
  onRow,
  detail,
}: {
  group: VenueGroup
  shown: PortfolioRow[]
  share: number
  coverage: Map<string, Coverage>
  showWallet: boolean
  // False while a ticked wallet is missing: the subtotals would be partial sums.
  complete: boolean
  names: Record<string, string>
  openId: string | null
  onRow: (id: string, trigger: HTMLElement) => void
  detail: (row: PortfolioRow) => React.ReactNode
}) {
  const grid = showWallet ? GRID_9 : GRID_8
  return (
    <section className="card min-w-0" aria-label={group.venue} data-testid={`pf-group-${group.venue}`}>
      <h2 className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 md:px-6">
        <span className="flex items-center gap-2.5 text-title font-semibold">
          <BrandMark id={group.venue.toLowerCase()} className="size-6 rounded-md" />
          {group.venue}
          <span className="text-meta font-normal text-muted-foreground">
            {shown.length} {shown.length === 1 ? "leg" : "legs"}
          </span>
        </span>
        <span className="order-last flex h-1.5 w-full overflow-hidden rounded-full bg-raised md:order-none md:w-40" role="img" aria-label={`${share.toFixed(0)}% of the portfolio`}>
          <span className="h-full bg-long" style={{ width: `${share}%` }} />
        </span>
        <span className="num ml-auto flex flex-wrap items-center gap-x-4 text-num font-normal">
          <span>{money(complete ? group.notionalUsd : null)}</span>
          <span>{signedMoney(complete ? group.pnlUsd : null)} uPnL</span>
          <span>{complete && group.carryPerDayUsd !== null ? `${signedUsd(group.carryPerDayUsd)}/day` : dash}</span>
        </span>
      </h2>
      <div className="border-t border-hairline">
        <div className={`hidden gap-3 px-6 py-2 caps-label lg:grid ${grid}`} aria-hidden="true">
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
        <ul className="divide-y divide-hairline">
          {shown.map((r) => (
            <li key={r.id}>
              <HoldingRow row={r} grid={grid} open={openId === r.id} onClick={onRow} coverage={coverage.get(r.coin)} wallet={showWallet ? (names[r.address.toLowerCase()] ?? shortAddress(r.address)) : null} />
              {openId === r.id && detail(r)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const muted = <span className="text-muted-foreground">{dash}</span>

function HoldingRow({ row: r, grid, open, onClick, coverage, wallet }: { row: PortfolioRow; grid: string; open: boolean; onClick: (id: string, trigger: HTMLElement) => void; coverage: Coverage | undefined; wallet: string | null }) {
  const perp = r.kind === "long" || r.kind === "short"
  const rate = r.fundingAnnualPct === null || r.carryPerDayUsd === null ? null : `${pct(r.fundingAnnualPct, 1)} ${r.carryPerDayUsd >= 0 ? "receive" : "pay"}`
  const tag = r.kind === "spot" && !r.hedged ? "Not hedged" : KIND_LABEL[r.kind]
  const cell = "num hidden text-right text-num lg:block"
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={(e) => onClick(r.id, e.currentTarget)}
      className={`grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2 text-left outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent md:px-6 lg:min-h-[52px] lg:gap-3 ${grid}`}
      data-testid={`pf-row-${r.id}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <TokenIcon coin={r.coin} className="size-7" />
        <span className="text-body font-medium">{r.coin}</span>
        <span className="rounded-full bg-raised px-2 py-0.5 text-label whitespace-nowrap text-long">{tag}</span>
      </span>
      <span className={cell}>{r.size.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>
      <span className="num text-right text-num">{money(r.valueUsd)}</span>
      <span className={cell}>{perp && r.entryPx !== null && r.markPx !== null ? `${formatPrice(r.entryPx)} → ${formatPrice(r.markPx)}` : muted}</span>
      <span className={cell}>{perp ? signedMoney(r.unrealizedPnlUsd) : muted}</span>
      <span className={cell}>{perp ? (rate ?? muted) : muted}</span>
      <span className={cell}>{perp && r.liqDistancePct !== null ? pct(r.liqDistancePct, 1) : muted}</span>
      {wallet !== null && <span className="hidden truncate text-body lg:block">{wallet}</span>}
      <span className={cell}>{r.kind === "cash" || coverage?.coveragePct == null ? muted : unsignedPct(coverage.coveragePct, 0)}</span>
      <span className="num col-span-2 text-meta text-muted-foreground lg:hidden">
        {r.size.toLocaleString("en-US", { maximumFractionDigits: 4 })} {r.coin}
        {perp && <> · uPnL {signedMoney(r.unrealizedPnlUsd)}</>}
      </span>
    </button>
  )
}

// A prediction is read-only here: no detail and no hedge button.
function PredictionsCard({ rows, failed }: { rows: PortfolioRow[]; failed: boolean }) {
  return (
    <section className="card min-w-0" aria-label="Polymarket" data-testid="pf-group-Polymarket">
      <h2 className="flex items-center gap-2.5 p-4 text-title font-semibold md:px-6">
        <BrandMark id="polymarket" className="size-6 rounded-md" />
        Polymarket
        <span className="text-meta font-normal text-muted-foreground">
          {rows.length} {rows.length === 1 ? "position" : "positions"}
        </span>
      </h2>
      {failed && <p className="border-t border-hairline px-4 py-2 text-body text-muted-foreground md:px-6">Polymarket did not answer. Try again in a minute.</p>}
      <ul className="divide-y divide-hairline border-t border-hairline">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-4 py-3 md:px-6" data-testid={`pf-row-${r.id}`}>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-1 text-body">{r.label}</span>
              <span className="text-meta text-muted-foreground">
                {r.coin} · {r.size.toFixed(1)} shares
              </span>
            </span>
            <span className="num text-right text-num">
              {money(r.valueUsd)}
              <span className="block text-meta text-muted-foreground">{signedMoney(r.unrealizedPnlUsd)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Diverging bars on a solid zero axis, one scale per column: PnL is dollars, carry is dollars a day.
function Diverging({ value, max, label }: { value: number; max: number; label: string }) {
  const w = max === 0 ? 0 : (Math.abs(value) / max) * 50
  return (
    <span className="relative block h-3" role="img" aria-label={label}>
      <span className="absolute inset-y-0 left-1/2 w-px bg-muted-foreground/40" />
      <span className={`absolute inset-y-0.5 rounded-sm ${value >= 0 ? "bg-accent" : "bg-short"}`} style={{ width: `${w}%`, left: value >= 0 ? "50%" : `${50 - w}%` }} />
    </span>
  )
}

// Collapsed by default on a narrow screen.
function PnlBreakdown({ rows, by, onBy, complete }: { rows: PortfolioRow[]; by: "asset" | "venue"; onBy: (b: "asset" | "venue") => void; complete: boolean }) {
  const wide = useIsWide()
  const [expanded, setExpanded] = useState<boolean | null>(null)
  const isOpen = expanded ?? wide
  const bars: BreakdownBar[] = breakdownOf(rows, by)
  const pnl = bars.reduce((s, b) => s + b.pnlUsd, 0)
  const carry = bars.reduce((s, b) => s + b.carryPerDayUsd, 0)
  const maxPnl = Math.max(0, ...bars.map((b) => Math.abs(b.pnlUsd)))
  const maxCarry = Math.max(0, ...bars.map((b) => Math.abs(b.carryPerDayUsd)))
  return (
    <section className="card min-w-0 p-4 md:p-6" data-testid="pf-breakdown">
      <div className="flex items-center justify-between gap-2">
        <h2>
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setExpanded(!isOpen)}
            className="flex items-center gap-1.5 rounded-md text-title font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent"
            data-testid="pf-breakdown-toggle"
          >
            Carry and PnL
            <ChevronDown className={`size-4 text-muted-foreground transition-transform duration-[180ms] motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </h2>
        {isOpen && (
          <div className="flex gap-0.5 rounded-lg bg-background p-0.5 text-meta" role="group" aria-label="Break down by">
            {(["asset", "venue"] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={by === b}
                onClick={() => onBy(b)}
                className={`rounded-md px-2.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-accent ${by === b ? "bg-raised text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                data-testid={`pf-bd-${b}`}
              >
                By {b === "asset" ? "group" : "venue"}
              </button>
            ))}
          </div>
        )}
      </div>
      {isOpen &&
        (bars.length === 0 ? (
          <p className="mt-4 text-body text-muted-foreground">No perp positions to break down.</p>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-body">
              Net carry at current rates: <span className="num">{complete ? `${signedUsd(carry)}/day` : dash}</span> · Unrealized PnL: <span className="num">{complete ? signedUsd(pnl) : dash}</span>
            </p>
            <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-meta sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)]">
              <span />
              <span className="text-muted-foreground">Unrealized PnL</span>
              <span className="text-muted-foreground">Carry per day</span>
              {bars.map((b) => (
                <BarRow key={b.key} bar={b} maxPnl={maxPnl} maxCarry={maxCarry} />
              ))}
            </div>
            <div className="sr-only">
            <table>
              <caption>Unrealized PnL and funding carry by {by}</caption>
              <thead>
                <tr>
                  <th>{by === "asset" ? "Group" : "Venue"}</th>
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
            </div>
          </div>
        ))}
    </section>
  )
}

function BarRow({ bar: b, maxPnl, maxCarry }: { bar: BreakdownBar; maxPnl: number; maxCarry: number }) {
  return (
    <>
      <span className="truncate font-medium">{b.key}</span>
      <span className="min-w-0 space-y-0.5">
        <Diverging value={b.pnlUsd} max={maxPnl} label={`${b.key} unrealized PnL ${signedUsd(b.pnlUsd)}`} />
        <span className="num block">{signedUsd(b.pnlUsd)}</span>
      </span>
      <span className="min-w-0 space-y-0.5">
        <Diverging value={b.carryPerDayUsd} max={maxCarry} label={`${b.key} carry ${signedUsd(b.carryPerDayUsd)} per day`} />
        <span className="num block">{signedUsd(b.carryPerDayUsd)}</span>
      </span>
    </>
  )
}
