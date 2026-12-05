import { X } from "lucide-react"
import type { PlanMessage } from "@/lib/chatStore"
import { ruleLine } from "@/lib/draft"
import { pct, unsignedPct } from "@/lib/format"
import { DRIFT_ALERT_PCT, formatUsd, isDriftAlert, isLiqAlert } from "@/lib/hedge"

// The gauge spans 80% to 120% hedged; the target band is 100% ± the drift alert threshold.
const MIN = 80
const MAX = 120
// Inset 4% at each end so a marker clamped to the edge stays fully inside the track.
const at = (hedgedPct: number) => `${4 + ((Math.min(MAX, Math.max(MIN, hedgedPct)) - MIN) / (MAX - MIN)) * 92}%`
// Drift is (spot - short) / spot, so the share of spot the short covers is 100 - drift.
const hedgedOf = (drift: number) => 100 - drift

const STATE = {
  off: { label: "Off target", dot: "bg-status-drifting" },
  liq: { label: "Near liquidation", dot: "bg-status-breached" },
  on: { label: "On target", dot: "bg-status-healthy" },
} as const

const STATUS_WORD = { drafted: "Waiting for your approval", approved: "Approved", rejected: "Rejected" } as const

// The right-hand result panel: shown only when the chat has a plan (an intent).
export function ResultPanel({ plan, onClose }: { plan: PlanMessage; onClose?: () => void }) {
  const d = plan.draft
  const g = plan.group
  const state = isLiqAlert(g.liqDistance) ? STATE.liq : isDriftAlert(d.driftBefore) ? STATE.off : STATE.on
  const before = hedgedOf(d.driftBefore)
  const after = hedgedOf(d.driftAfter)
  const exec = plan.exec
  const status = exec ? (exec.ok && exec.status === "filled" ? "Filled on testnet" : exec.ok && exec.status === "resting" ? "Resting on testnet" : "Not executed") : STATUS_WORD[d.status]
  return (
    <section
      className="space-y-5 rounded-3xl border border-raised bg-panel/80 p-5 shadow-[0_20px_60px_-24px_rgba(0,0,0,0.7)] md:p-6"
      aria-label="The fix"
      data-testid="result-panel"
    >
      <div className="flex items-center gap-2.5">
        <span className={`size-2.5 rounded-full ${state.dot}`} aria-hidden="true" />
        <h2 className="text-base font-medium">
          {d.underlying}: {state.label}
        </h2>
        {onClose && (
          <button
            type="button"
            aria-label="Close result panel"
            onClick={onClose}
            className="ml-auto grid size-7 place-items-center rounded-md text-subtle hover:bg-raised hover:text-foreground"
            data-testid="result-panel-close"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div>
        <div className="relative h-2.5 rounded-full bg-raised" role="img" aria-label={`Hedged ${unsignedPct(before, 1)} now, ${unsignedPct(after, 1)} after the fix`} data-testid="result-gauge">
          <span
            className="absolute inset-y-0 rounded-full bg-status-healthy/70"
            style={{ left: at(100 - DRIFT_ALERT_PCT), right: `calc(100% - ${at(100 + DRIFT_ALERT_PCT)})` }}
          />
          <span
            className="absolute top-1/2 size-3 -translate-1/2 rounded-full border-2 border-panel bg-foreground/60"
            style={{ left: at(after) }}
            title="After the fix"
          />
          <span
            className={`absolute top-1/2 size-5 -translate-1/2 rounded-full border-4 border-panel ${state.dot} shadow-[0_0_0_4px_rgba(245,184,65,0.15)]`}
            style={{ left: at(before) }}
            title="Now"
          />
        </div>
        <div className="mt-2.5 flex justify-between text-xs text-subtle">
          <span>Under</span>
          <span>
            On target ({100 - DRIFT_ALERT_PCT}–{100 + DRIFT_ALERT_PCT}%)
          </span>
          <span>Over</span>
        </div>
      </div>

      <div className="border-t border-raised pt-4">
        <h3 className="mb-2.5 text-xs font-medium text-muted-foreground">The fix</h3>
        <dl className="divide-y divide-raised rounded-2xl bg-background/60 px-4 text-sm">
          <Row label="Hedged" before={unsignedPct(before, 1)} after={`${unsignedPct(after, 1)} hedged`} testid="result-hedged" />
          <Row label="Drift" before={pct(d.driftBefore)} after={pct(d.driftAfter)} testid="result-drift" />
          <div className="flex items-baseline justify-between gap-3 py-3">
            <dt className="text-muted-foreground">Order</dt>
            <dd className="text-right font-medium" data-testid="result-order">
              {d.side === "sell" ? "Sell" : "Buy"} {d.market} perp · {formatUsd(d.notionalUsd)}
            </dd>
          </div>
        </dl>
      </div>

      <p className={`text-xs leading-5 ${d.decision.kind === "deny" ? "text-status-breached" : "text-muted-foreground"}`}>{ruleLine(d.decision)}</p>
      <p className="flex items-center justify-between gap-2 border-t border-raised pt-4 text-xs text-subtle">
        <span data-testid="result-status">{status}</span>
        <span>{plan.source === "demo" ? "Demo data · " : ""}Hyperliquid testnet</span>
      </p>
    </section>
  )
}

function Row({ label, before, after, testid }: { label: string; before: string; after: string; testid: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right" data-testid={testid}>
        <span className="text-muted-foreground">{before}</span>
        <span className="px-1.5 text-subtle" aria-label="to">
          →
        </span>
        <span className="font-semibold">{after}</span>
      </dd>
    </div>
  )
}
