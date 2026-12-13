import { useState } from "react"
import { Button } from "@/components/ui/button"
import { addPostedItem } from "@/lib/audit/postEvent"
import type { DataSource } from "@/lib/demo"
import type { Draft } from "@/lib/draft"
import { DEMO_SIGNER_LABEL, requestExecute, resultWords, type ExecuteReply, type ExecuteResult } from "@/lib/execute"
import { formatUsd } from "@/lib/hedge"
import { useFreeze } from "@/lib/useFreeze"

type Step = { kind: "idle" } | { kind: "confirm" } | { kind: "sending" } | { kind: "done"; result: ExecuteResult }

// M7: an approved, M6-allowed intent can be sent as ONE testnet order, after a second confirm step.
// The server re-checks the approval, M6 and the caps before anything is signed.
// `done` restores a result already shown (the chat keeps it in the session); `onDone` reports a new one.
export function ExecutePanel({
  draft: d,
  source,
  done: shown,
  onDone,
}: {
  draft: Draft
  source: DataSource
  done?: ExecuteResult
  onDone?: (reply: ExecuteReply) => void
}) {
  const [step, setStep] = useState<Step>(shown ? { kind: "done", result: shown } : { kind: "idle" })
  const u = d.underlying
  const { view } = useFreeze()
  // Fail closed: disabled until the server says it is not frozen. The server enforces it either way.
  const frozen = view === null || view.frozen

  async function confirm() {
    setStep({ kind: "sending" })
    const reply = await requestExecute(d, source)
    const { audit, ...result } = reply
    if (audit) addPostedItem(audit)
    setStep({ kind: "done", result: result as ExecuteResult })
    onDone?.(reply)
  }

  const done = step.kind === "done" ? step.result : null
  const placed = done?.ok === true && done.status !== "error"
  return (
    <div className="space-y-2 rounded-md border border-dashed p-3" data-testid={`exec-panel-${u}`}>
      <p className="text-sm text-muted-foreground" data-testid={`exec-label-${u}`}>
        {DEMO_SIGNER_LABEL}
      </p>
      {step.kind === "idle" && (
        <Button size="sm" disabled={frozen} onClick={() => setStep({ kind: "confirm" })} data-testid={`exec-btn-${u}`}>
          Execute on testnet
        </Button>
      )}
      {step.kind === "idle" && view !== null && view.frozen && (
        <p className="text-sm text-destructive" data-testid={`exec-frozen-${u}`}>
          {view.known ? "Frozen: execution is stopped. Unfreeze it in Settings → Permissions." : "Could not reach the server, so execution stays off."}
        </p>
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
