import type { Explanation } from "@/lib/explain"

export type ExplainState =
  | { underlying: string; status: "loading" }
  | {
      underlying: string
      status: "done"
      explanation: Explanation
      model?: string
      // The explain request failed, so `explanation` was built in the browser.
      unreachable: boolean
    }

// All text is rendered as plain text. Nothing here is set as HTML.
export function ExplainPanel({ state }: { state: ExplainState }) {
  if (state.status === "loading") {
    return (
      <div className="rounded-md border p-4 text-muted-foreground" data-testid="explain-loading">
        Explaining {state.underlying}…
      </div>
    )
  }
  const { explanation: e } = state
  return (
    <div className="space-y-3 rounded-md border p-4" data-testid="explain-panel">
      <h3 className="font-medium">Explain: {state.underlying}</h3>
      <Section title="What's off" text={e.whatsOff} />
      <Section title="Why it matters" text={e.whyItMatters} />
      <Section title="Safe to ignore" text={e.safeToIgnore} />
      <p className="text-sm text-muted-foreground" data-testid="explain-source">
        {e.source === "llm" ? `AI explanation (${state.model})` : "Rule-based explanation"}
      </p>
      {state.unreachable && (
        <p className="text-sm text-muted-foreground" data-testid="explain-unreachable">
          The explain service was unreachable, so this text was built in your browser.
        </p>
      )}
    </div>
  )
}

function Section({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h4 className="text-sm font-medium">{title}</h4>
      <p>{text}</p>
    </div>
  )
}
