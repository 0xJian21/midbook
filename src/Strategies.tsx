import { Link } from "react-router"
import { DEFAULT_POLICY_CONFIG } from "@/lib/policy/config"
import { DRIFT_ALERT_PCT, LIQ_DISTANCE_ALERT_PCT, formatUsd } from "@/lib/hedge"

const c = DEFAULT_POLICY_CONFIG

// What the agent runs today, stated plainly. Nothing here is configurable yet.
export function StrategiesPage() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 md:px-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Strategies</h1>
        <p className="text-muted-foreground">The strategies the agent watches for you. Each check runs when you ask in chat.</p>
      </header>
      <section className="space-y-4 rounded-2xl border border-raised bg-panel/60 p-5" data-testid="strategy-basis">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-medium">Basis hedge</h2>
          <span className="rounded-full bg-status-healthy-bg px-2.5 py-0.5 text-xs text-status-healthy">Active</span>
          <span className="text-sm text-muted-foreground">Hyperliquid connector</span>
        </div>
        <p className="text-[15px] leading-7">
          Spot long plus a perp short on the same underlying, earning funding. Midbook groups the two legs, watches drift,
          funding and liquidation distance, and states a fix when the hedge drifts.
        </p>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Item label="Drift alert" value={`above ${DRIFT_ALERT_PCT}%`} />
          <Item label="Liquidation alert" value={`under ${LIQ_DISTANCE_ALERT_PCT}% away`} />
          <Item label="Per-order cap" value={formatUsd(c.maxOrderUsd)} />
          <Item label="Per-day cap" value={formatUsd(c.maxDayUsd)} />
          <Item label="Markets" value={c.markets.join(", ")} />
          <Item label="Execution" value="One approved IOC order on Hyperliquid testnet" />
        </dl>
        <Link to="/app" className="inline-block text-sm text-accent underline-offset-4 hover:underline">
          Check a hedge in chat
        </Link>
      </section>
      <section className="space-y-2 rounded-2xl border border-dashed border-raised p-5" data-testid="strategy-planned">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-medium">Perp + prediction-market hedge</h2>
          <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs text-muted-foreground">Not built yet</span>
        </div>
        <p className="text-sm text-muted-foreground">
          A testnet perp leg paired with a Polymarket outcome leg. Planned; the Polymarket leg would be preview-only.
        </p>
      </section>
    </main>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-background/60 px-3.5 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  )
}
