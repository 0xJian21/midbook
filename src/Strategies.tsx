import { useSyncExternalStore } from "react"
import { Link, Navigate, useNavigate, useSearchParams } from "react-router"
import { ChartCandlestick, Hand, Layers } from "lucide-react"
import { ConsoleModal, ListItem } from "@/ConsoleModal"
import { PredictionHedge } from "@/PredictionHedge"
import { Button } from "@/components/ui/button"
import { getSessions, subscribeSessions } from "@/lib/chatStore"
import { LIQ_DISTANCE_ALERT_PCT, formatUsd } from "@/lib/hedge"
import { loadPermissions } from "@/lib/permissions"

type Step = { label: string; detail: string; approval?: boolean; preview?: boolean }
type Strategy = {
  id: string
  name: string
  icon: typeof Layers
  status: "Active" | "Template"
  connectors: string
  summary: string
  inputs: [string, string][]
  steps: Step[]
  use: { label: string; to: string }
}

function strategies(): Strategy[] {
  const p = loadPermissions()
  const caps = `${formatUsd(p.maxOrderUsd)} per order, ${formatUsd(p.maxDayUsd)} per day`
  return [
    {
      id: "basis",
      name: "Basis hedge",
      icon: Layers,
      status: "Active",
      connectors: "Hyperliquid",
      summary:
        "Spot long plus a perp short on the same underlying, earning funding. Midbook groups the two legs, watches drift, funding and liquidation distance, and states a fix when the hedge drifts.",
      inputs: [
        ["Address", "A Hyperliquid address, or the demo portfolio"],
        ["Drift alert", `above ${p.driftPct}% (your Permissions)`],
        ["Liquidation alert", `under ${LIQ_DISTANCE_ALERT_PCT}% away`],
        ["Caps", caps],
        ["Coins", p.coins.join(", ") || "none allowed"],
      ],
      steps: [
        { label: "Read", detail: "Public Hyperliquid info API, no keys" },
        { label: "Group", detail: "Pair each spot balance with its perp short" },
        { label: "Check", detail: "Drift, funding, liquidation distance" },
        { label: "Policy", detail: `M6 caps: ${caps}` },
        { label: "Intent", detail: "Size, drift before and after, the why" },
        { label: "You approve", detail: "A single-use approval for this one move", approval: true },
        { label: "Execute", detail: "One IOC order on Hyperliquid testnet" },
        { label: "Audit", detail: "Intent, approval and fill on Hedera testnet" },
      ],
      use: { label: "Use in chat", to: "/app?demo=1" },
    },
    {
      id: "prediction",
      name: "Hedge in prediction market",
      icon: ChartCandlestick,
      status: "Template",
      connectors: "Hyperliquid + Polymarket",
      summary:
        "A Hyperliquid perp leg paired with a Polymarket outcome that pays on the move the perp loses on. See the combined payoff, then state the perp leg as an intent. Only the perp leg executes, on testnet; the Polymarket leg is a preview.",
      inputs: [
        ["Perp leg", "Long or short, size in USD"],
        ["Outcome", "A live Polymarket question, YES or NO, and a stake"],
        ["Caps", caps],
      ],
      steps: [
        { label: "Pick a side", detail: "Long or short the perp" },
        { label: "Pick an outcome", detail: "Live Polymarket odds" },
        { label: "Payoff", detail: "Combined chart, max loss, when it pays" },
        { label: "Policy", detail: "M6 checks the perp leg" },
        { label: "You approve", detail: "A single-use approval for the perp leg", approval: true },
        { label: "Perp leg", detail: "Hyperliquid testnet order" },
        { label: "Polymarket leg", detail: "Preview only, never traded", preview: true },
      ],
      use: { label: "Open the hedge page", to: "/app/prediction" },
    },
  ]
}

// /app/strategies: what the agent runs, in a Claude-settings-style modal. ?s=<id> picks one. The old
// ?template=prediction link now opens the prediction hedge page.
export function StrategiesPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  if (params.get("template") === "prediction") {
    const session = params.get("session")
    return <Navigate to={`/app/prediction${session ? `?session=${encodeURIComponent(session)}` : ""}`} replace />
  }
  const all = strategies()
  const picked = params.get("s")
  const s = all.find((x) => x.id === picked) ?? all[0]
  const list = (
    <ul className="flex flex-col gap-0.5">
      {all.map((x) => (
        <li key={x.id}>
          <ListItem
            selected={x.id === s.id}
            onSelect={() => setParams({ s: x.id }, { replace: true })}
            icon={<x.icon className="size-4 shrink-0 text-accent" aria-hidden="true" />}
            label={x.name}
            trailing={<span className="text-[11px] text-subtle">{x.status}</span>}
            testId={`strategy-item-${x.id}`}
          />
        </li>
      ))}
    </ul>
  )
  const detail = (
    <article className="flex min-w-0 flex-col gap-5 p-5 sm:p-6" data-testid={`strategy-${s.id}`}>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-semibold">{s.name}</h3>
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${s.status === "Active" ? "bg-status-healthy-bg text-status-healthy" : "bg-raised text-muted-foreground"}`}>
            {s.status}
          </span>
          <span className="text-sm text-muted-foreground">{s.connectors}</span>
        </div>
        <p className="text-[15px] leading-7 text-foreground/90">{s.summary}</p>
      </header>
      <section aria-label="How it runs" className="space-y-3">
        <h4 className="text-sm font-semibold">How it runs</h4>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="strategy-steps">
          {s.steps.map((st, i) => (
            <li
              key={st.label}
              className={`relative rounded-xl border p-3 text-sm ${
                st.approval ? "border-accent/60 bg-accent/10" : st.preview ? "border-dashed border-raised" : "border-border bg-background/40"
              }`}
              data-approval={st.approval ? "true" : undefined}
            >
              <span className="font-figure text-[11px] text-subtle">{String(i + 1).padStart(2, "0")}</span>
              <span className="mt-0.5 flex items-center gap-1.5 font-medium">
                {st.approval && <Hand className="size-3.5 text-accent" aria-hidden="true" />}
                {st.label}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{st.detail}</span>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">
          <Hand className="mr-1 inline size-3 text-accent" aria-hidden="true" />
          The highlighted step is the approval point: nothing after it runs without your single-use approval.
        </p>
      </section>
      <section aria-label="Inputs" className="space-y-2">
        <h4 className="text-sm font-semibold">Inputs</h4>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {s.inputs.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-background/60 px-3.5 py-2.5">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button className="h-9 rounded-full px-5" onClick={() => navigate(s.use.to)} data-testid={`strategy-use-${s.id}`}>
          {s.use.label}
        </Button>
        <Button variant="outline" className="h-9 rounded-full px-5" onClick={() => navigate("/app/settings")}>
          Edit permissions
        </Button>
      </div>
    </article>
  )
  return (
    <ConsoleModal
      title="Strategies"
      description="What the agent watches for you, step by step, and where it stops for your approval."
      list={list}
      detail={detail}
      showDetail={picked !== null}
      onBack={() => setParams({}, { replace: true })}
      testId="strategies-modal"
    />
  )
}

// /app/prediction: Hedge in prediction market, pre-filled from the chat session in ?session= when there is one.
export function PredictionPage() {
  const [params] = useSearchParams()
  const sessions = useSyncExternalStore(subscribeSessions, getSessions)
  const session = sessions.find((s) => s.id === params.get("session"))
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 md:px-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Hedge in prediction market</h1>
        <p className="text-muted-foreground">
          Pair a Hyperliquid perp with a Polymarket outcome. Only the perp leg executes, on testnet, after your single-use approval; the Polymarket leg
          is a preview.
        </p>
      </header>
      <section className="min-w-0 rounded-2xl border border-raised bg-panel/60 p-5" data-testid="strategy-prediction">
        <PredictionHedge key={session?.id ?? "none"} session={session} />
      </section>
      <Link to={session ? `/app/c/${session.id}` : "/app"} className="text-sm text-accent underline-offset-4 hover:underline" data-testid="strategy-prediction-chat">
        {session ? "Back to the chat" : "Ask in chat: \u201chedge with a prediction market\u201d"}
      </Link>
    </main>
  )
}
