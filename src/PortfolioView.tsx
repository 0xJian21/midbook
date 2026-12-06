import { useState } from "react"
import { HedgeGroups } from "@/HedgeGroups"
import { Positions } from "@/Positions"
import { Snapshot } from "@/Snapshot"
import type { AggregatedPortfolio } from "@/lib/aggregate"
import type { DataSource } from "@/lib/demo"
import type { OnDraftEvent } from "@/lib/draft"
import { postDraftEvent } from "@/lib/audit/postEvent"
import { dash } from "@/lib/format"
import { smallUngrouped } from "@/lib/dust"
import { formatUsd, groupLegs } from "@/lib/hedge"
import type { ChartKind, History, Range, Unit } from "@/lib/history"

const money = (v: string | null) => (v === null ? dash : formatUsd(Number(v)))

function Stat({ label, id, value, big = false }: { label: string; id: string; value: string; big?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] tracking-wider text-snapshot-label uppercase">{label}</dt>
      <dd className={`font-figure ${big ? "text-3xl" : "text-lg"} font-medium text-snapshot-text`} data-testid={`stat-${id}`}>
        {value}
      </dd>
    </div>
  )
}

export function PortfolioView({
  p,
  history,
  range,
  onRange,
  source,
  showChip,
  updatedAt,
  loading,
  scope,
  onDraftEvent,
  part,
}: {
  // overview: the net worth chart; positions: the perps table and hedge groups.
  part: "overview" | "positions"
  p: AggregatedPortfolio
  history: History | null
  range: Range
  onRange: (r: Range) => void
  source: DataSource
  showChip: boolean
  updatedAt: number | null
  loading: boolean
  // Address (or "demo") that decided drafts are stored under.
  scope: string
  onDraftEvent?: OnDraftEvent
}) {
  const [chart, setChart] = useState<ChartKind>("cumulative")
  const [unit, setUnit] = useState<Unit>("usd")
  const [showSmall, setShowSmall] = useState(false)
  const account =
    p.accountValue !== null && p.totalMarginUsed !== null
      ? { accountValue: p.accountValue, totalMarginUsed: p.totalMarginUsed }
      : null
  const groups = groupLegs(p.positions, p.balances, p.markets)
  const isEmpty = p.positions.length === 0 && p.balances.length === 0
  if (p.complete && isEmpty) return <p>No perp positions or spot balances in these wallets.</p>
  if (part === "overview")
    return (
      <div className="space-y-3">
      <Snapshot
        view={p}
        history={history}
        source={source}
        showChip={showChip}
        updatedAt={updatedAt}
        range={range}
        onRange={onRange}
        chart={chart}
        onChart={setChart}
        unit={unit}
        onUnit={setUnit}
        loading={loading}
        stats={
          <dl className="space-y-4">
            <Stat label="Overall value" id="account-value" value={money(p.accountValue)} big />
            <div className="flex gap-8">
              <Stat label="Margin used" id="margin-used" value={money(p.totalMarginUsed)} />
              <Stat label="Withdrawable" id="withdrawable" value={money(p.withdrawable)} />
            </div>
          </dl>
        }
      />
      {!p.complete && (
        <p className="text-sm text-muted-foreground" data-testid="partial-note">
          Totals show {dash} until every ticked wallet has loaded ({p.contributing.length} of {p.contributing.length + p.missing.length} loaded).
        </p>
      )}
      </div>
    )
  return (
    <div className="space-y-5">
      <Positions
        view={p}
        history={history}
        range={range}
        showSmall={showSmall}
        onShowSmall={setShowSmall}
        ungroupedSmall={smallUngrouped(groups.filter((g) => !g.hedged), p.markets)}
      />
      {account && p.complete && (
        <HedgeGroups
          key={scope}
          groups={groups}
          account={account}
          source={source}
          showSmall={showSmall}
          markets={p.markets}
          scope={scope}
          onDraftEvent={onDraftEvent ?? ((e) => void postDraftEvent(e, source === "demo" ? "demo" : "live"))}
        />
      )}
    </div>
  )
}
