import { useState } from "react"
import { Snapshot } from "@/Snapshot"
import type { AggregatedPortfolio } from "@/lib/aggregate"
import type { DataSource } from "@/lib/demo"
import { dash, unsignedPct } from "@/lib/format"
import { formatUsd } from "@/lib/hedge"
import type { ChartKind, History, Range, Unit } from "@/lib/history"

const money = (v: string | null) => (v === null ? dash : formatUsd(Number(v)))

function Stat({ label, id, value, big = false }: { label: string; id: string; value: string; big?: boolean }) {
  return (
    <div>
      <dt className="caps-label">{label}</dt>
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
}: {
  p: AggregatedPortfolio
  history: History | null
  range: Range
  onRange: (r: Range) => void
  source: DataSource
  showChip: boolean
  updatedAt: number | null
  loading: boolean
}) {
  const [chart, setChart] = useState<ChartKind>("cumulative")
  const [unit, setUnit] = useState<Unit>("usd")
  const isEmpty = p.positions.length === 0 && p.balances.length === 0
  // Under portfolio margin the perp margin used ~ equals the perp account value; the ratio is the real figure (as in the top strip).
  const pmr = p.portfolioMarginRatio
  if (p.complete && isEmpty) return <p>No perp positions or spot balances in these wallets.</p>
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
          <div className="space-y-4">
            <dl>
              <Stat label="Perp account value" id="account-value" value={money(p.accountValue)} big />
            </dl>
            <dl className="flex gap-8">
              {pmr !== null && Number.isFinite(pmr) ? (
                <Stat label="Portfolio margin ratio" id="margin-used" value={unsignedPct(pmr * 100, 1)} />
              ) : (
                <Stat label="Margin used" id="margin-used" value={money(p.totalMarginUsed)} />
              )}
              <Stat label="Withdrawable" id="withdrawable" value={money(p.withdrawable)} />
            </dl>
          </div>
        }
      />
      {!p.complete && (
        <p className="text-sm text-muted-foreground" data-testid="partial-note">
          Totals show {dash} until every ticked wallet has loaded ({p.contributing.length} of {p.contributing.length + p.missing.length} loaded).
        </p>
      )}
      </div>
  )
}
