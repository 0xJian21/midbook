import { useEffect, useState } from "react"
import { useNavigate } from "react-router"
import { ChartCandlestick, Check, Hand, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LIQ_DISTANCE_ALERT_PCT, formatUsd } from "@/lib/hedge"
import { loadPermissions } from "@/lib/permissions"

type Phase = "input" | "check" | "approve" | "execute"
type Step = { label: string; detail: string; phase: Phase; approval?: boolean }
type Strategy = {
  id: string
  name: string
  icon: typeof Layers
  status: "Active" | "Template"
  connectors: string
  summary: string
  inputs: [string, string][]
  steps: Step[]
  use: { label: string; run: string }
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
        ["Wallets", "Your book in Portfolio"],
        ["Drift alert", `above ${p.driftPct}% (your Permissions)`],
        ["Liquidation alert", `under ${LIQ_DISTANCE_ALERT_PCT}% away`],
        ["Caps", caps],
        ["Coins", p.coins.join(", ") || "none allowed"],
      ],
      steps: [
        { phase: "input", label: "Read", detail: "Public Hyperliquid info API, no keys" },
        { phase: "input", label: "Group", detail: "Pair each spot balance with its perp short" },
        { phase: "check", label: "Check", detail: "Drift, funding, liquidation distance" },
        { phase: "check", label: "Policy", detail: `Your caps: ${caps}` },
        { phase: "check", label: "Intent", detail: "Size, drift before and after, the why" },
        { phase: "approve", label: "You approve", detail: "A single-use approval for this one move", approval: true },
        { phase: "execute", label: "Execute", detail: "One IOC order on Hyperliquid testnet" },
        { phase: "execute", label: "Audit", detail: "Intent, approval and fill in the audit log" },
      ],
      use: { label: "Run in chat", run: "Check my hedges and hedge the one that drifted." },
    },
    {
      id: "prediction",
      name: "Hedge in prediction market",
      icon: ChartCandlestick,
      status: "Template",
      connectors: "Hyperliquid + Polymarket",
      summary:
        "A Hyperliquid perp leg paired with a Polymarket outcome that pays on the move the perp loses on. See the combined payoff, then state the perp leg as an intent. The perp leg executes on testnet; the Polymarket leg is manual for now.",
      inputs: [
        ["Perp leg", "Long or short, size in USD"],
        ["Outcome", "A live Polymarket question, YES or NO, and a stake"],
        ["Caps", caps],
      ],
      steps: [
        { phase: "input", label: "Pick a side", detail: "Long or short the perp" },
        { phase: "input", label: "Pick an outcome", detail: "Live Polymarket odds" },
        { phase: "check", label: "Payoff", detail: "Combined chart, max loss, when it pays" },
        { phase: "check", label: "Policy", detail: "Your caps check the perp leg" },
        { phase: "approve", label: "You approve", detail: "A single-use approval for the perp leg", approval: true },
        { phase: "execute", label: "Perp leg", detail: "Hyperliquid testnet order" },
        { phase: "execute", label: "Polymarket leg", detail: "Manual for now, in-app soon" },
      ],
      use: { label: "Run in chat", run: "Hedge a BTC perp with a prediction market." },
    },
  ]
}

const PHASES: { id: Phase; label: string }[] = [
  { id: "input", label: "Inputs" },
  { id: "check", label: "Checks" },
  { id: "approve", label: "Your approval" },
  { id: "execute", label: "Execute" },
]

// Walks through the steps on a loop; with reduced motion every step shows as done.
function useWalk(n: number, key: string) {
  const [i, setI] = useState(0)
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
  useEffect(() => {
    if (reduced) return
    const t = setInterval(() => setI((x) => (x + 1) % (n + 3)), 900)
    return () => clearInterval(t)
  }, [n, key, reduced])
  return reduced ? n : Math.min(i, n)
}

// Settings → Strategies: pick one, watch how it runs, then use it in chat.
export function StrategiesPanel({ picked, onPick, onPermissions }: { picked: string | null; onPick: (id: string) => void; onPermissions: () => void }) {
  const navigate = useNavigate()
  const all = strategies()
  const s = all.find((x) => x.id === picked) ?? all[0]
  const at = useWalk(s.steps.length, s.id)
  return (
    <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-6" data-testid={`strategy-${s.id}`}>
      <div role="tablist" aria-label="Strategies" className="grid gap-3 sm:grid-cols-2">
        {all.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={x.id === s.id}
            onClick={() => onPick(x.id)}
            data-testid={`strategy-item-${x.id}`}
            className="flex min-w-0 items-start gap-3 rounded-2xl border border-border bg-background/40 p-4 text-left outline-none transition-colors hover:border-accent/40 focus-visible:ring-2 focus-visible:ring-ring aria-selected:border-accent/60 aria-selected:bg-accent/10"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-raised">
              <x.icon className="size-5 text-accent" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-medium">{x.name}</span>
              <span className="block text-xs text-muted-foreground">
                {x.status} · {x.connectors}
              </span>
            </span>
          </button>
        ))}
      </div>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">{s.name}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${s.status === "Active" ? "bg-status-healthy-bg text-status-healthy" : "bg-raised text-muted-foreground"}`}>{s.status}</span>
          <span className="text-sm text-muted-foreground">{s.connectors}</span>
        </div>
        <p className="text-[15px] leading-7 text-foreground/90">{s.summary}</p>
      </header>
      <section aria-label="How it runs" className="space-y-3">
        <h3 className="text-sm font-semibold">How it runs</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="strategy-steps" data-at={at}>
          {PHASES.map((ph) => {
            const steps = s.steps.map((st, i) => ({ st, i })).filter(({ st }) => st.phase === ph.id)
            const approve = ph.id === "approve"
            return (
              <div key={ph.id} className={`rounded-xl border p-3 ${approve ? "border-accent/60 bg-accent/10" : "border-border bg-background/40"}`}>
                <p className={`mb-2 text-[11px] font-medium tracking-wider uppercase ${approve ? "text-accent" : "text-subtle"}`}>{ph.label}</p>
                <ol className="space-y-2">
                  {steps.map(({ st, i }) => {
                    const state = i < at ? "done" : i === at ? "now" : "next"
                    return (
                      <li
                        key={st.label}
                        data-state={state}
                        data-approval={st.approval ? "true" : undefined}
                        className={`flex gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-all duration-300 ${state === "now" ? "bg-raised shadow-[0_0_0_1px_var(--accent)]" : ""} ${state === "next" ? "text-muted-foreground" : ""}`}
                      >
                        <span
                          className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border font-figure text-[10px] transition-colors ${
                            state === "done" ? "border-status-healthy bg-status-healthy/20 text-status-healthy" : state === "now" ? "border-accent text-accent" : "border-border text-subtle"
                          }`}
                        >
                          {state === "done" ? <Check className="size-3" aria-hidden="true" /> : st.approval ? <Hand className="size-3" aria-hidden="true" /> : i + 1}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">{st.label}</span>
                          <span className="block text-xs text-muted-foreground">{st.detail}</span>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </div>
            )
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          <Hand className="mr-1 inline size-3 text-accent" aria-hidden="true" />
          Nothing after the approval runs without your yes, given once for that one move.
        </p>
      </section>
      <section aria-label="Inputs" className="space-y-2">
        <h3 className="text-sm font-semibold">Inputs</h3>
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
        <Button className="h-9 rounded-full px-5" onClick={() => navigate("/app", { state: { run: s.use.run } })} data-testid={`strategy-use-${s.id}`}>
          {s.use.label}
        </Button>
        <Button variant="outline" className="h-9 rounded-full px-5" onClick={onPermissions}>
          Edit permissions
        </Button>
      </div>
    </div>
  )
}
