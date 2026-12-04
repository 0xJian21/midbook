import { useState } from "react"
import { Button } from "@/components/ui/button"
import { addPostedItem } from "@/lib/audit/postEvent"
import type { DataSource } from "@/lib/demo"
import type { Draft } from "@/lib/draft"
import { DEMO_SIGNER_LABEL, requestExecute, resultWords, type ExecuteResult } from "@/lib/execute"
import { formatUsd } from "@/lib/hedge"

type Step = { kind: "idle" } | { kind: "confirm" } | { kind: "sending" } | { kind: "done"; result: ExecuteResult }

// M7: an approved, M6-allowed intent can be sent as ONE testnet order, after a second confirm step.
// The server re-checks the approval, M6 and the caps before anything is signed.
export function ExecutePanel({ draft: d, source }: { draft: Draft; source: DataSource }) {
  const [step, setStep] = useState<Step>({ kind: "idle" })
  const u = d.underlying

  async function confirm() {
    setStep({ kind: "sending" })
    const { audit, ...result } = await requestExecute(d, source)
    if (audit) addPostedItem(audit)
    setStep({ kind: "done", result: result as ExecuteResult })
  }

  const done = step.kind === "done" ? step.result : null
  const placed = done?.ok === true && done.status !== "error"
  return (
    <div className="space-y-2 rounded-md border border-dashed p-3" data-testid={`exec-panel-${u}`}>
      <p className="text-sm text-muted-foreground" data-testid={`exec-label-${u}`}>
        {DEMO_SIGNER_LABEL}
      </p>
      {step.kind === "idle" && (
        <Button size="sm" onClick={() => setStep({ kind: "confirm" })} data-testid={`exec-btn-${u}`}>
          Execute on testnet
        </Button>
      )}
      {(step.kind === "confirm" || step.kind === "sending") && (
        <div className="space-y-2">
          <p className="break-words text-sm font-medium" data-testid={`exec-confirm-text-${u}`}>
            Place one IOC {d.side} order on Hyperliquid testnet for {d.market} perp, up to {formatUsd(d.notionalUsd)}?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={step.kind === "sending"} onClick={confirm} data-testid={`exec-confirm-${u}`}>
              {step.kind === "sending" ? "Sending…" : "Confirm"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={step.kind === "sending"}
              onClick={() => setStep({ kind: "idle" })}
              data-testid={`exec-cancel-${u}`}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      {done && (
        <p
          role="status"
          className={`break-words text-sm ${placed ? "font-medium" : "text-destructive"}`}
          data-testid={`exec-result-${u}`}
        >
          {resultWords(done, d.market)}
        </p>
      )}
    </div>
  )
}
