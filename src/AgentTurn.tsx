import { useState } from "react"
import { CheckCircle2, ChevronDown, CircleAlert, Loader2 } from "lucide-react"
import { Mascot } from "@/Mascot"
import { PredictionHedge } from "@/PredictionHedge"
import { HedgeShowMe } from "@/HedgeShowMe"
import type { AgentStep, AgentTurnMessage, CalculatorMessage, Session } from "@/lib/chatStore"

// One model-backed reply (v4): the mascot thinks, the tool cards land one by one, and the answer opens only once
// everything has loaded. Model text is shown as plain text, never as HTML.
export function AgentTurnView({ m }: { m: AgentTurnMessage }) {
  const settled = m.status === "done" || m.status === "error"
  return (
    <div className="space-y-4" data-testid="agent-turn" data-status={m.status}>
      {m.status === "thinking" && (
        <p className="flex items-center gap-2.5 text-[15px] text-muted-foreground" role="status" data-testid="agent-thinking">
          <Mascot state="thinking" className="h-6" />
          <span className="think-dots">Thinking</span>
        </p>
      )}
      {m.steps.length > 0 && (
        <ol className="divide-y divide-raised/60 overflow-hidden rounded-2xl border border-raised bg-panel/60" aria-label="What I checked" data-testid="agent-steps">
          {m.steps.map((s) => (
            <StepCard key={s.id} step={s} />
          ))}
        </ol>
      )}
      {m.status === "working" && m.steps.every((s) => s.status !== "running") && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Putting it together…
        </p>
      )}
      {settled && m.answer && (
        <div className="answer-in space-y-3 text-[15px] leading-7 break-words" data-testid="agent-answer">
          {m.answer.split(/\n{2,}/).map((p, i) => (
            <p key={i} className="whitespace-pre-wrap">
              {p}
            </p>
          ))}
        </div>
      )}
      {m.status === "error" && m.error && (
        <p className="border-l-2 border-status-breached pl-3 text-[15px] leading-7" role="alert" data-testid="agent-error">
          {m.error}
        </p>
      )}
    </div>
  )
}

function StepCard({ step }: { step: AgentStep }) {
  const [open, setOpen] = useState(false)
  const detail = step.detail ?? []
  return (
    <li className="animate-in fade-in slide-in-from-bottom-1 fill-mode-both" data-testid="agent-step" data-status={step.status}>
      <button
        type="button"
        aria-expanded={open}
        disabled={detail.length === 0}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors enabled:hover:bg-raised/40 focus-visible:bg-raised/40"
      >
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-full ${
            step.status === "running" ? "text-accent" : step.status === "ok" ? "bg-status-healthy-bg text-status-healthy" : "bg-status-breached-bg text-status-breached"
          }`}
        >
          {step.status === "running" ? (
            <Loader2 className="size-4 animate-spin" aria-label="Running" />
          ) : step.status === "ok" ? (
            <CheckCircle2 className="size-3.5" aria-label="Done" />
          ) : (
            <CircleAlert className="size-3.5" aria-label="Failed" />
          )}
        </span>
        <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2.5">
          <span className="block shrink-0 text-[15px] font-medium">{step.status === "running" ? `${step.title}…` : step.title}</span>
          {step.result && <span className="block text-sm text-muted-foreground sm:truncate">{step.result}</span>}
        </span>
        {detail.length > 0 && <ChevronDown className={`size-4 shrink-0 text-subtle transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />}
      </button>
      {open && (
        <ul className="space-y-1 px-4 pb-3.5 pl-13 text-sm text-muted-foreground">
          {detail.map((line, i) => (
            <li key={i} className="font-figure text-[12.5px] leading-5 break-words">
              {line}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

// The hedge calculator in the chat: the same editable perp + prediction view as before, opened at the agent's values.
export function CalculatorView({ m, s }: { m: CalculatorMessage; s: Session }) {
  return (
    <section className="space-y-3 rounded-2xl border border-raised bg-panel/60 p-4 md:p-5" aria-label="Hedge calculator" data-testid="chat-calculator">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">Hedge a perp with a prediction market</h3>
        <HedgeShowMe underlying={m.underlying} side={m.side} />
      </div>
      <PredictionHedge session={s} initial={{ underlying: m.underlying, side: m.side, notionalUsd: m.sizeUsd, marketId: m.marketId }} />
    </section>
  )
}
