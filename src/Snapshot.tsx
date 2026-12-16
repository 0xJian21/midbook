import { useState, useSyncExternalStore, type ReactNode } from "react"
import { Area, AreaChart, Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Button } from "@/components/ui/button"
import { Unavailable } from "@/Unavailable"
import type { AggregatedPortfolio } from "@/lib/aggregate"
import { DATA_SOURCE_LABEL, type DataSource } from "@/lib/demo"
import { dash, snapPct, snapUsd } from "@/lib/format"
import {
  apr,
  capitalOf,
  chartData,
  dailyPoints,
  groupWeekly,
  historyLimit,
  historyNotes,
  limitedText,
  isWeekly,
  netLabel,
  netPnl,
  sumPoints,
  tickLabel,
  xTickLabels,
  labelEvery,
  yDomain,
  yTicks,
  type ChartKind,
  type Datum,
  type History,
  type Range,
  type Unit,
} from "@/lib/history"

const ACCENT = "var(--color-accent)"
const NEGATIVE = "var(--color-snapshot-leg-dim)"
const LABEL = "var(--color-snapshot-label)"
const HISTORY_TIP = "History is unavailable: it is still loading or failed to load for a ticked address."

const DESKTOP = "(min-width: 768px)"
const useDesktop = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(DESKTOP)
      m.addEventListener("change", cb)
      return () => m.removeEventListener("change", cb)
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  )

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string
  value: T
  options: { value: T; text: string; title?: string }[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-lg bg-white/5 p-0.5 ${className}`}>
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          size="sm"
          variant={value === o.value ? "secondary" : "ghost"}
          aria-pressed={value === o.value}
          title={o.title}
          className="text-snapshot-text"
          onClick={() => onChange(o.value)}
        >
          {o.text}
        </Button>
      ))}
    </div>
  )
}

function TooltipBox({ active, payload, unit, weekly }: { active?: boolean; payload?: { payload: Datum }[]; unit: Unit; weekly: boolean }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  const f = unit === "usd" ? snapUsd : snapPct
  return (
    <div
      data-testid="chart-tooltip"
      className="rounded-md border border-snapshot-border bg-snapshot-surface px-2.5 py-1.5 text-xs text-snapshot-text shadow-lg"
    >
      {weekly ? "Week of " : ""}
      {d.label} · {f(d.value)} · Funding {f(d.funding)}, Fees {f(d.fees)}
    </div>
  )
}

// Only the outer end (away from the $0 baseline) is rounded, at 2px.
function BarShape(props: { x?: number; y?: number; width?: number; height?: number; value?: number }) {
  const { x = 0, y = 0, width = 0, height = 0, value = 0 } = props
  const top = Math.min(y, y + height)
  const h = Math.abs(height)
  if (h === 0 || width === 0) return null
  const r = Math.min(2, width / 2, h)
  const d =
    value >= 0
      ? `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + width - r} Q${x + width},${top} ${x + width},${top + r} V${top + h} Z`
      : `M${x},${top} H${x + width} V${top + h - r} Q${x + width},${top + h} ${x + width - r},${top + h} H${x + r} Q${x},${top + h} ${x},${top + h - r} Z`
  return <path d={d} fill={value >= 0 ? ACCENT : NEGATIVE} data-testid="bar" />
}

function Chart({ kind, data, unit, weekly, mobile }: { kind: ChartKind; data: Datum[]; unit: Unit; weekly: boolean; mobile: boolean }) {
  const values = data.map((d) => d.value)
  const ticks = yTicks(values, unit)
  const domain = yDomain(values)
  const labels = data.map((d) => d.label)
  // About 5 labels at 390 (every 7 days on 30D) and about 10 at 1440 (every 3 days on 30D).
  // Never closer than ~48px: the step also follows the real plot width (container minus the 64px Y axis and 28px right margin).
  const [width, setWidth] = useState(600)
  const plotWidth = width - 64 - 28
  const every = Math.max(
    weekly ? (mobile ? 4 : 2) : mobile ? 7 : 3,
    Math.ceil(data.length / (mobile ? 5 : 10)),
    labelEvery(data.length, plotWidth),
  )
  const common = {
    data,
    // 28px on the right keeps the last x-axis date (sitting on the last point) from being clipped.
    margin: { top: 8, right: 28, bottom: 0, left: 0 },
  }
  const axes = (
    <>
      <XAxis dataKey="label" interval={0} domain={labels} ticks={xTickLabels(labels, every, plotWidth)} tickLine={false} axisLine={false} tick={{ fill: LABEL, fontSize: 11 }} />
      <YAxis
        width={64}
        ticks={ticks}
        // Show all of them: by default Recharts drops the $0 tick when it sits close to the max tick.
        interval={0}
        domain={domain}
        tickLine={false}
        axisLine={false}
        tickFormatter={(v: number) => tickLabel(v, unit)}
        tick={{ fill: LABEL, fontSize: 11 }}
      />
      <Tooltip cursor={false} content={<TooltipBox unit={unit} weekly={weekly} />} isAnimationActive={false} />
    </>
  )
  const height = mobile ? 120 : 160
  return (
    <div data-testid={`chart-${kind}`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }} onResize={(w) => setWidth(w)}>
        {kind === "cumulative" ? (
          <AreaChart {...common}>
            {axes}
            <ReferenceLine y={0} stroke={LABEL} strokeOpacity={0.5} />
            <Area type="monotone" dataKey="value" stroke={ACCENT} strokeWidth={2} fill={ACCENT} fillOpacity={0.1} dot={false} isAnimationActive={false} />
          </AreaChart>
        ) : (
          <BarChart {...common}>
            {axes}
            {ticks
              .filter((t) => t !== 0)
              .map((t) => (
                <ReferenceLine key={t} y={t} stroke={LABEL} strokeOpacity={0.4} strokeDasharray="3 3" />
              ))}
            <ReferenceLine y={0} stroke={LABEL} />
            <Bar dataKey="value" shape={<BarShape />} isAnimationActive={false} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}

export function Snapshot({
  view,
  history,
  source,
  showChip,
  updatedAt,
  range,
  onRange,
  chart,
  onChart,
  unit: unitState,
  onUnit,
  stats,
  loading,
}: {
  view: AggregatedPortfolio
  history: History | null
  source: DataSource
  showChip: boolean
  updatedAt: number | null
  range: Range
  onRange: (r: Range) => void
  chart: ChartKind
  onChart: (c: ChartKind) => void
  unit: Unit
  onUnit: (u: Unit) => void
  stats: ReactNode
  // History for the selected range is being fetched: say so instead of showing the failed copy.
  loading: boolean
}) {
  const mobile = !useDesktop()
  const capital = capitalOf(view.accountValue)
  const unit: Unit = capital === null ? "usd" : unitState
  const days = dailyPoints(history, range)
  const weekly = history !== null && isWeekly(history, range)
  const comps = days ? sumPoints(days) : { funding: null, lending: null, fees: null }
  const net = netPnl(comps)
  const n = days?.length ?? 0

  const conv = (usd: number | null) => {
    if (usd === null) return dash
    if (unit === "usd") return snapUsd(usd)
    const a = apr(usd, n, capital)
    return a === null ? dash : snapPct(a)
  }
  const part = (id: string, what: string, usd: number | null) =>
    usd === null && loading ? <span data-testid={`snapshot-${id}`}>{dash}</span> : usd === null ? <Unavailable what={what} tip={HISTORY_TIP} testId={`snapshot-${id}`} /> : <span data-testid={`snapshot-${id}`}>{conv(usd)}</span>

  const points = days && chart === "daily" && weekly ? groupWeekly(days) : days
  const data = points ? chartData(points, chart, unit, capital) : null
  const barWeekly = chart === "daily" && weekly
  const limit = history ? historyLimit(history, range) : null
  const notes = history ? historyNotes(history, limit !== null) : []

  return (
    <section
      data-testid="snapshot"
      aria-label="Snapshot"
      className="@container space-y-4 rounded-2xl border border-snapshot-border bg-snapshot-surface p-4 text-snapshot-text md:p-6"
    >
      <h2 className="sr-only">Snapshot</h2>
      <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>{stats}</div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium tracking-wider text-snapshot-label uppercase">Net PnL</span>
            {showChip && (
              <span
                data-testid="data-source-badge"
                className="rounded-full border border-snapshot-border px-2 py-0.5 text-[11px] text-snapshot-label"
              >
                {DATA_SOURCE_LABEL[source]}
              </span>
            )}
            <span className="ml-auto text-xs text-snapshot-label">
              Updated <span data-testid="last-updated">{updatedAt === null ? dash : new Date(updatedAt).toLocaleTimeString("en-GB")}</span>
            </span>
          </div>
          <div>
            <div data-testid="snapshot-net" className="font-figure text-[40px] leading-tight font-medium text-snapshot-text">
              {net !== null ? (
                conv(net)
              ) : loading ? (
                <span data-testid="snapshot-loading">Loading…</span>
              ) : (
                <Unavailable what="Net PnL" tip={HISTORY_TIP} />
              )}
            </div>
            <div data-testid="snapshot-net-label" className="text-[11px] tracking-wider text-snapshot-label">
              {netLabel()}
              {unit === "apr" ? " · APR" : ""}
            </div>
          </div>
          <p className="text-sm text-snapshot-label" data-testid="snapshot-split">
            Funding {part("funding", "Funding", comps.funding)} · Lending <Unavailable what="Lending" testId="snapshot-lending" /> · Fees{" "}
            {part("fees", "Fees", comps.fees === null ? null : 0 - comps.fees)}
          </p>
          {notes.length > 0 && (
            <p className="text-xs text-snapshot-label" data-testid="snapshot-notes">
              {notes.join(" · ")}
            </p>
          )}
          <div className="grid grid-cols-2 items-center gap-2 @xl:grid-cols-[1fr_auto_auto]">
            <Segmented
              label="Chart type"
              value={chart}
              onChange={onChart}
              className="order-1 justify-self-start"
              options={[
                { value: "cumulative", text: "Cumulative" },
                { value: "daily", text: "Daily" },
              ]}
            />
            {capital !== null && (
              <Segmented
                label="Unit"
                value={unit}
                onChange={onUnit}
                className="order-2 justify-self-end md:order-3"
                options={[
                  { value: "usd", text: "$", title: "Dollars" },
                  { value: "apr", text: "APR", title: "Annualised, over today's account value" },
                ]}
              />
            )}
            <Segmented
              label="Range"
              value={range}
              onChange={onRange}
              className="order-3 col-span-2 justify-self-start md:order-2 md:col-span-1 md:justify-self-end"
              options={[
                { value: "7D", text: "7D" },
                { value: "30D", text: "30D" },
                {
                  value: "All",
                  text: barWeekly ? "Weekly" : "All",
                  title: "Everything fetched: up to the last 365 days, less where Hyperliquid's history is cut off",
                },
              ]}
            />
          </div>
          {limit && (
            <p className="text-xs text-snapshot-label md:text-right" data-testid="snapshot-limited">
              {limitedText(limit)}
            </p>
          )}
          <div data-testid="snapshot-chart">
            {data ? (
              <Chart kind={chart} data={data} unit={unit} weekly={barWeekly} mobile={mobile} />
            ) : loading ? (
              <p className="text-sm text-snapshot-label" data-testid="snapshot-chart-loading">
                Loading…
              </p>
            ) : (
              <p className="text-sm text-snapshot-label" data-testid="snapshot-chart-unavailable">
                Chart unavailable: {HISTORY_TIP}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
