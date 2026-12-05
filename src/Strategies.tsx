import { useSyncExternalStore } from "react"
import { Link, useSearchParams } from "react-router"
import { PredictionHedge } from "@/PredictionHedge"
import { Button } from "@/components/ui/button"
import { getSessions, subscribeSessions } from "@/lib/chatStore"
import { DEFAULT_POLICY_CONFIG } from "@/lib/policy/config"
import { DRIFT_ALERT_PCT, LIQ_DISTANCE_ALERT_PCT, formatUsd } from "@/lib/hedge"

const c = DEFAULT_POLICY_CONFIG

// What the agent runs today, stated plainly. ?template=prediction opens the perp + prediction-market hedge
// template, pre-filled from the chat session in ?session= when there is one.
export function StrategiesPage() {
  const [params, setParams] = useSearchParams()
  const sessions = useSyncExternalStore(subscribeSessions, getSessions)
  const session = sessions.find((s) => s.id === params.get("session"))
  const open = params.get("template") === "prediction"
  return (
    <main className={`mx-auto flex w-full flex-col gap-6 px-4 py-8 md:px-6 ${open ? "max-w-5xl" : "max-w-3xl"}`}>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Strategies</h1>
        <p className="text-muted-foreground">The strategies the agent watches for you. Each check runs when you ask in chat.</p>
      </header>
      <section className="order-2 space-y-4 rounded-2xl border border-raised bg-panel/60 p-5" data-testid="strategy-basis">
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
      <section className={`min-w-0 space-y-4 rounded-2xl border border-raised bg-panel/60 p-5 ${open ? "order-1" : "order-3"}`} data-testid="strategy-prediction">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-medium">Perp + prediction-market hedge</h2>
          <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs text-muted-foreground">Template</span>
          <span className="text-sm text-muted-foreground">Hyperliquid + Polymarket connectors</span>
        </div>
        <p className="text-[15px] leading-7">
          A Hyperliquid perp leg paired with a Polymarket outcome that pays on the move the perp loses on. See the combined
          payoff, then state the perp leg as an intent. Only the perp leg executes, on testnet; the Polymarket leg is a
          preview.
        </p>
        {open ? (
          <PredictionHedge key={session?.id ?? "none"} session={session} />
        ) : (
          <Button className="h-9 rounded-full px-5" onClick={() => setParams((p) => (p.set("template", "prediction"), p))} data-testid="strategy-prediction-open">
            Open the template
          </Button>
        )}
        <Link to={session ? `/app/c/${session.id}` : "/app"} className="inline-block text-sm text-accent underline-offset-4 hover:underline" data-testid="strategy-prediction-chat">
          {session ? "Back to the chat" : "Ask in chat: \u201chedge with a prediction market\u201d"}
        </Link>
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
