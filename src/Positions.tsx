import { useState } from "react"
import { ChevronRight, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Unavailable } from "@/Unavailable"
import type { AggregatedPortfolio } from "@/lib/aggregate"
import { isSmallBalance } from "@/lib/dust"
import { dash, signedUsd, size, snapUsd } from "@/lib/format"
import { formatPrice, formatUsd, groupLegs, type HedgeGroup } from "@/lib/hedge"
import { netPnl, strategyComponents, type Components, type History, type Range } from "@/lib/history"
import { legsText, strategyStatus, type StrategyStatus } from "@/lib/strategy"

const HISTORY_TIP = "History is unavailable: it is still loading or failed to load for a ticked address."

const CHIP: Record<Exclude<StrategyStatus, "unknown">, { text: string; icon: typeof CircleCheck; cls: string }> = {
  healthy: { text: "Healthy", icon: CircleCheck, cls: "bg-status-healthy/15 text-status-healthy" },
  drifting: { text: "Drifting", icon: TriangleAlert, cls: "bg-status-drifting/15 text-status-drifting" },
  breached: { text: "Breached", icon: CircleAlert, cls: "bg-status-breached/15 text-status-breached" },
}

// Icon + word + fill, never colour alone.
function StatusChip({ coin, status, hedged }: { coin: string; status: StrategyStatus; hedged: boolean }) {
  if (status === "unknown") {
    // A single leg has nothing to judge; a hedge group that lands here is missing its inputs.
    return (
      <span
        data-testid={`status-${coin}`}
        className="text-snapshot-leg-dim"
        title={hedged ? "Not enough data to judge this position." : "Not in a hedge group"}
      >
        {dash}
      </span>
    )
  }
  const { text, icon: Icon, cls } = CHIP[status]
  return (
    <span data-testid={`status-${coin}`} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
      <Icon aria-hidden="true" className="size-3.5" />
      {text}
    </span>
  )
}

const money = (v: string | null) => (v === null ? dash : formatUsd(Number(v)))
const price = (v: string | null) => (v === null ? dash : formatPrice(Number(v)))

function Split({ coin, c, unattributed }: { coin: string; c: Components; unattributed: number }) {
  const part = (v: number | null, what: string) =>
    v === null ? <Unavailable what={what} tip={HISTORY_TIP} /> : <span>{snapUsd(what === "Fees" ? 0 - v : v)}</span>
  return (
    <div data-testid={`position-split-${coin}`} className="text-sm text-snapshot-leg">
      Funding {part(c.funding, "Funding")} · Lending <Unavailable what="Lending" /> · Fees {part(c.fees, "Fees")}
      {unattributed > 0 && (
        <p className="text-xs text-snapshot-leg-dim" data-testid={`position-split-note-${coin}`}>
          Fees exclude {formatUsd(unattributed)} paid on fills that cannot be matched to a coin.
        </p>
      )}
    </div>
  )
}

function Row({
  id,
  head,
  figure,
  chip,
  detail,
}: {
  id: string
  head: { coin: string; legs: string; size: string }
  figure: React.ReactNode
  chip: React.ReactNode
  detail: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <li data-testid={`position-${id}`} className="border-t border-snapshot-border py-3 first:border-t-0">
      <button
        type="button"
        data-testid={`position-toggle-${id}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ChevronRight aria-hidden="true" className={`size-4 shrink-0 text-snapshot-leg-dim transition-transform ${open ? "rotate-90" : ""}`} />
        <span className="font-medium text-snapshot-text">{head.coin}:</span>
        <span className="text-snapshot-leg">{head.legs}</span>
        <span aria-hidden="true" className="text-snapshot-leg-dim">·</span>
        <span className="text-snapshot-leg">{head.size}</span>
        {figure !== null && (
          <>
            <span aria-hidden="true" className="text-snapshot-leg-dim">·</span>
            <span className="font-figure text-snapshot-text">{figure}</span>
          </>
        )}
        {chip !== null && (
          <>
            <span aria-hidden="true" className="text-snapshot-leg-dim">·</span>
            {chip}
          </>
        )}
      </button>
      {open && (
        <div data-testid={`position-detail-${id}`} className="mt-3 space-y-3 pl-6">
          {detail}
        </div>
      )}
    </li>
  )
}

function PerpDetail({ p }: { p: NonNullable<HedgeGroup["perp"]> }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Perp size</TableHead>
          <TableHead className="text-right">Entry</TableHead>
          <TableHead className="text-right">Position value</TableHead>
          <TableHead className="text-right">Unrealized PnL</TableHead>
          <TableHead className="text-right">Leverage</TableHead>
          <TableHead className="text-right">Liq. price</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>{size(Number(p.szi))}</TableCell>
          <TableCell className="text-right">{price(p.entryPx)}</TableCell>
          <TableCell className="text-right">{money(p.positionValue)}</TableCell>
          <TableCell className="text-right">{signedUsd(Number(p.unrealizedPnl))}</TableCell>
          <TableCell className="text-right">{p.leverage ? `${p.leverage.value}x ${p.leverage.type}` : dash}</TableCell>
          <TableCell className="text-right">{price(p.liquidationPx)}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  )
}

const SpotDetail = ({ b }: { b: { coin: string; total: string; hold: string } }) => (
  <p className="text-sm text-snapshot-leg" data-testid={`spot-detail-${b.coin}`}>
    Spot {b.coin}: total {size(Number(b.total))} · hold {size(Number(b.hold))}
  </p>
)

export function Positions({
  view,
  history,
  range,
  showSmall,
  onShowSmall,
  ungroupedSmall,
}: {
  view: AggregatedPortfolio
  history: History | null
  range: Range
  showSmall: boolean
  onShowSmall: (v: boolean) => void
  // Underlyings with a small leg in the Ungrouped legs table, which the same toggle drives.
  ungroupedSmall: string[]
}) {
  const groups = groupLegs(view.positions, view.balances, view.markets)
  const grouped = new Set(groups.flatMap((g) => (g.spot ? [g.spot] : [])))
  // Balances groupLegs leaves out (stablecoins): shown as plain rows, they have no strategy.
  const cash = view.balances.filter((b) => !grouped.has(b))
  // Under $1 is hidden by default: stablecoin rows, and spot-only rows (a spot balance with no perp leg).
  // A group with a perp leg is never hidden for a small spot residual. Totals are not affected.
  const small = (b: { coin: string; total: string; hold: string }) => isSmallBalance(b, view.markets)
  const smallGroups = new Set(groups.filter((g) => g.spot && !g.perp && small(g.spot)))
  const smallCash = new Set(cash.filter(small))
  const smallNames = new Set([...smallGroups].map((g) => g.underlying))
  const hidden = smallGroups.size + smallCash.size + ungroupedSmall.filter((u) => !smallNames.has(u)).length
  const shownGroups = showSmall ? groups : groups.filter((g) => !smallGroups.has(g))
  const shownCash = showSmall ? cash : cash.filter((b) => !smallCash.has(b))
  return (
    <section data-testid="positions" aria-label="Positions" className="rounded-2xl border border-snapshot-border bg-snapshot-surface p-4 text-snapshot-text md:p-6">
      <h2 className="mb-2 text-lg font-medium">Positions</h2>
      <ul>
        {shownGroups.map((g) => {
          const c = strategyComponents(history, range, g.underlying)
          const net = netPnl(c)
          const lead = g.spot ? Number(g.spot.total) : Math.abs(Number(g.perp?.szi ?? 0))
          return (
            <Row
              key={g.underlying}
              id={g.underlying}
              head={{ coin: g.underlying, legs: legsText(g), size: `${size(Math.abs(lead))} ${g.underlying}` }}
              figure={
                net === null ? (
                  <Unavailable what="Strategy net PnL" tip={HISTORY_TIP} testId={`position-pnl-${g.underlying}`} />
                ) : (
                  <span data-testid={`position-pnl-${g.underlying}`}>{snapUsd(net)}</span>
                )
              }
              chip={<StatusChip coin={g.underlying} status={strategyStatus(g)} hedged={g.hedged} />}
              detail={
                <>
                  <Split coin={g.underlying} c={c} unattributed={c.unattributedFees} />
                  {g.perp && <PerpDetail p={g.perp} />}
                  {g.spot && <SpotDetail b={g.spot} />}
                </>
              }
            />
          )
        })}
        {shownCash.map((b) => (
          <Row
            key={b.coin}
            id={b.coin}
            head={{ coin: b.coin, legs: "spot balance", size: `${size(Number(b.total))} ${b.coin}` }}
            figure={null}
            chip={null}
            detail={<SpotDetail b={b} />}
          />
        ))}
      </ul>
      {groups.length === 0 && cash.length === 0 && <p className="text-snapshot-label">No perp positions or spot balances.</p>}
      {(hidden > 0 || showSmall) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="small-balances-toggle"
          aria-pressed={showSmall}
          className="mt-2 text-snapshot-label"
          onClick={() => onShowSmall(!showSmall)}
        >
          {showSmall ? "Hide small balances" : `Show small balances (${hidden})`}
        </Button>
      )}
    </section>
  )
}
