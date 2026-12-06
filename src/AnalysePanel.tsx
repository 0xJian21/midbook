import { useState } from "react"
import { useNavigate } from "react-router"
import { Bot, Check, LoaderCircle, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { createSession, saveSession } from "@/lib/chatStore"
import { fixFromPortfolio, sendMessage } from "@/lib/chatRun"
import { describeDraft, draftHedgeFix, type Draft } from "@/lib/draft"
import type { Portfolio } from "@/lib/hyperliquid"
import { loadPermissions, policyFor } from "@/lib/permissions"
import { analysePortfolio, type Analysis, type Item } from "@/lib/portfolioModel"

const AGENT_PROMPT = "Analyse my portfolio: concentration, unhedged exposure, funding cost and liquidation risk. Suggest intents I can approve."

type Suggestion = { address: string; draft: Draft; state: "open" | "rejected" | "sending"; size: string }

// "Analyse portfolio": concentration, unhedged exposure, drift and funding, plus one suggested fix per drifted
// hedge (M6-checked against your Permissions). Accept states it in a chat for your approval; Adjust changes its size.
export function AnalysePanel({ items, list, demo }: { items: Item[]; list: { address: string; portfolio: Portfolio }[]; demo: boolean }) {
  const navigate = useNavigate()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])

  function run() {
    const rules = loadPermissions()
    const a = analysePortfolio(items, list, rules.driftPct)
    setAnalysis(a)
    setSuggestions(
      a.drifted.slice(0, 3).flatMap(({ address, group }) => {
        const d = draftHedgeFix(group, policyFor(rules), undefined, Date.now())
        return d ? [{ address, draft: d, state: "open" as const, size: String(Math.round(d.notionalUsd)) }] : []
      }),
    )
  }

  async function accept(s: Suggestion, adjusted: boolean) {
    setSuggestions((xs) => xs.map((x) => (x === s ? { ...x, state: "sending" } : x)))
    const session = createSession(Date.now())
    saveSession(session)
    navigate(`/app/c/${session.id}`)
    const size = adjusted ? Number(s.size) : undefined
    await fixFromPortfolio(session.id, demo ? "Show me the demo portfolio" : `Check ${s.address}`, s.draft.underlying, size && size > 0 ? size : undefined)
  }

  // The agent's read (OpenRouter, with the same read-only tools as the chat) in a new chat; any intent it suggests goes
  // through the usual card, Permissions check and single-use approval.
  function askAgent() {
    const session = createSession(Date.now())
    saveSession(session)
    navigate(`/app/c/${session.id}`)
    void sendMessage(session.id, AGENT_PROMPT, { userInitiated: true })
  }

  return (
    <section className="space-y-4 rounded-2xl border border-accent/25 bg-accent/5 p-4 sm:p-5" aria-labelledby="analyse-title" data-testid="analyse">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="analyse-title" className="flex items-center gap-2 font-medium">
            <Sparkles className="size-4 text-accent" aria-hidden="true" /> Portfolio analysis
          </h3>
          <p className="text-xs text-muted-foreground">From your positions and your Permissions. Nothing moves without your approval.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="rounded-full px-4" onClick={askAgent} disabled={items.length === 0 || demo} data-testid="analyse-agent">
            <Bot aria-hidden="true" /> Ask the agent
          </Button>
          <Button size="sm" className="rounded-full px-4" onClick={run} disabled={items.length === 0} data-testid="analyse-run">
            {analysis ? "Analyse again" : "Analyse"}
          </Button>
        </div>
      </div>
      {analysis && (
        <>
          <dl className="grid gap-2 sm:grid-cols-2" data-testid="analyse-findings">
            {analysis.findings.map((f) => (
              <div key={f.id} className={`rounded-lg border px-3 py-2.5 text-sm ${f.tone === "warn" ? "border-status-drifting/30" : "border-border"}`} data-testid={`finding-${f.id}`}>
                <dt className={`text-xs font-medium ${f.tone === "warn" ? "text-status-drifting" : "text-status-healthy"}`}>{f.title}</dt>
                <dd className="mt-0.5">{f.text}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Suggested intents</h4>
            {suggestions.length === 0 && <p className="text-sm text-muted-foreground">No fix to suggest: nothing has drifted past your threshold.</p>}
            {suggestions.map((s) =>
              s.state === "rejected" ? (
                <p key={s.draft.id} className="text-xs text-subtle">
                  {s.draft.underlying} suggestion dismissed.
                </p>
              ) : (
                <article key={s.draft.id} className="space-y-2.5 rounded-lg border border-border bg-background/60 p-3 text-sm" data-testid={`suggestion-${s.draft.underlying}`}>
                  <p>{describeDraft(s.draft)}.</p>
                  <p className={`text-xs ${s.draft.decision.kind === "allow" ? "text-status-healthy" : "text-status-breached"}`}>
                    {s.draft.decision.kind === "allow" ? "Within your limits." : "Over your limits: Adjust the size, or it will be denied."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => void accept(s, false)} disabled={s.state === "sending"} data-testid={`suggestion-accept-${s.draft.underlying}`}>
                      {s.state === "sending" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSuggestions((xs) => xs.map((x) => (x === s ? { ...x, state: "rejected" } : x)))}
                      data-testid={`suggestion-reject-${s.draft.underlying}`}
                    >
                      <X aria-hidden="true" /> Reject
                    </Button>
                    <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                      Size $
                      <input
                        type="number"
                        min={1}
                        value={s.size}
                        onChange={(e) => setSuggestions((xs) => xs.map((x) => (x === s ? { ...x, size: e.target.value } : x)))}
                        className="h-8 w-20 rounded-md border border-input bg-transparent px-2 font-figure text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Adjusted size for ${s.draft.underlying} in USD`}
                        data-testid={`suggestion-size-${s.draft.underlying}`}
                      />
                    </label>
                    <Button size="sm" variant="outline" onClick={() => void accept(s, true)} disabled={s.state === "sending"} data-testid={`suggestion-adjust-${s.draft.underlying}`}>
                      Adjust and accept
                    </Button>
                  </div>
                </article>
              ),
            )}
          </div>
        </>
      )}
    </section>
  )
}
