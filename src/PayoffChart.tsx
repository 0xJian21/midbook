import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { formatUsd } from "@/lib/hedge"
import { niceTicks } from "@/lib/predictionHedge"
import type { PayoffPoint } from "@/lib/signals/payoff"

// Brand data-viz rules (design/brand-kit/sheets/dataviz-sheet.png): the legs are neutral greys (never
// green/red), the combined series is the accent, colour means risk only (a faint red wash under $0).
const LEG_PERP = "#5E6E88"
const LEG_PREDICTION = "#B4C0D4"
const ACCENT = "var(--color-accent)"
const LABEL = "#8B99AE"
const LOSS = "var(--color-status-breached)"
const PROFIT = "var(--color-status-healthy)"

const SERIES = [
  { key: "perp", name: "Perp leg", color: LEG_PERP, width: 1.6, dash: "5 4" },
  { key: "prediction", name: "Prediction leg", color: LEG_PREDICTION, width: 1.6, dash: undefined },
  { key: "combined", name: "Combined", color: ACCENT, width: 2.4, dash: undefined },
] as const

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 })
const plain = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
const tick = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(v) < 1000 ? plain.format(Math.abs(v)) : compact.format(Math.abs(v))}`

const signed = (v: number) => `${v >= 0 ? "+" : "−"}${formatUsd(Math.abs(v))}`

function TooltipBox({ active, payload }: { active?: boolean; payload?: { payload: PayoffPoint }[] }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-[10px] border border-white/12 bg-[#121A27] px-3 py-2 text-xs shadow-lg" data-testid="payoff-tooltip">
      <p className="font-figure text-[11px] text-[#8B99AE]">At {formatUsd(p.price)}</p>
      <p className="mt-0.5 text-sm font-semibold">{signed(p.combined)} combined</p>
      <p className="font-figure text-[11px] text-muted-foreground">
        perp {signed(p.perp)} · prediction {signed(p.prediction)}
      </p>
    </div>
  )
}

// Perp, prediction and combined P&L at expiry across terminal prices. The data carries both limits at the
// threshold, so the prediction and combined lines step vertically there.
// The price ranges where the combined P&L is above zero, from the plotted points (edges at the zero crossings).
export function profitZones(points: PayoffPoint[]): [number, number][] {
  const zones: [number, number][] = []
  let start: number | null = null
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const prev = points[i - 1]
    const cross = (a: PayoffPoint, b: PayoffPoint) => (a.price === b.price ? a.price : a.price + ((b.price - a.price) * (0 - a.combined)) / (b.combined - a.combined))
    if (p.combined > 0 && start === null) start = prev && prev.combined <= 0 ? cross(prev, p) : p.price
    if (p.combined <= 0 && start !== null) {
      zones.push([start, cross(prev, p)])
      start = null
    }
  }
  if (start !== null) zones.push([start, points.at(-1)!.price])
  return zones.filter(([a, b]) => b > a)
}

// glow: the "Show me" explainer lights the profit band up.
export function PayoffChart({ points, threshold, entry, height = 240, glow = false }: { points: PayoffPoint[]; threshold: number; entry: number; height?: number; glow?: boolean }) {
  const zones = profitZones(points)
  const values = points.flatMap((p) => [p.perp, p.prediction, p.combined])
  const yTicks = niceTicks(Math.min(0, ...values), Math.max(0, ...values))
  const domain: [number, number] = [yTicks[0], yTicks.at(-1)!]
  const first = points[0].price
  const last = points.at(-1)!.price
  const xTicks = niceTicks(first, last, 6).filter((t) => t >= first && t <= last)
  return (
    <figure className="space-y-2" data-testid="payoff-chart" data-zones={zones.length}>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height }}>
          <LineChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <ReferenceArea y1={domain[0]} y2={0} fill={LOSS} fillOpacity={0.05} ifOverflow="hidden" />
            {zones.map(([x1, x2], i) => (
              <ReferenceArea
                key={i}
                x1={x1}
                x2={x2}
                fill={PROFIT}
                fillOpacity={glow ? 0.22 : 0.1}
                className={glow ? "profit-glow" : undefined}
                ifOverflow="hidden"
                label={i === 0 ? { value: "profit zone", position: "insideBottom", fill: PROFIT, fontSize: 11 } : undefined}
              />
            ))}
            <XAxis
              dataKey="price"
              type="number"
              domain={[first, last]}
              ticks={xTicks}
              tickFormatter={tick}
              tickLine={false}
              axisLine={false}
              tick={{ fill: LABEL, fontSize: 11, fontFamily: "var(--font-figure)" }}
            />
            <YAxis
              domain={domain}
              ticks={yTicks}
              interval={0}
              tickFormatter={tick}
              tickLine={false}
              axisLine={false}
              width={60}
              tick={{ fill: LABEL, fontSize: 11, fontFamily: "var(--font-figure)" }}
            />
            <ReferenceLine y={0} stroke={LABEL} strokeOpacity={0.6} />
            <ReferenceLine x={entry} stroke={LABEL} strokeOpacity={0.35} strokeDasharray="2 4" />
            <ReferenceLine
              x={threshold}
              stroke={LABEL}
              strokeDasharray="3 3"
              label={{ value: `threshold ${tick(threshold)}`, // Drawn on the side of the line with more room, so it is never clipped.
                position: threshold > (first + last) / 2 ? "insideTopRight" : "insideTopLeft", fill: LABEL, fontSize: 11, fontFamily: "var(--font-figure)" }}
            />
            <Tooltip cursor={{ stroke: LABEL, strokeOpacity: 0.4, strokeDasharray: "3 3" }} content={<TooltipBox />} isAnimationActive={false} />
            {SERIES.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.name}
                type="linear"
                stroke={s.color}
                strokeWidth={s.width}
                strokeDasharray={s.dash}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                activeDot={s.key === "combined" ? { r: 4, fill: ACCENT, stroke: "#0b0f14", strokeWidth: 2 } : false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {SERIES.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <svg width="18" height="6" aria-hidden="true">
              <line x1="1" y1="3" x2="17" y2="3" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" />
            </svg>
            {s.name}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-status-healthy/25" aria-hidden="true" />
          Profit zone{zones.length ? `: ${zones.map(([a, b]) => `${tick(a)} to ${tick(b)}`).join(", ")}` : ": none at these sizes"}
        </span>
        <span className="text-subtle">P&L at expiry vs terminal price · dotted line: entry</span>
      </figcaption>
    </figure>
  )
}
