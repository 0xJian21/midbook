import { useEffect, useState, useSyncExternalStore } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import type { AuditEvent, DraftEventKind } from "@/lib/audit/audit"
import {
  hashscanTopicUrl,
  type AuditListItem,
  type AuditResponse,
} from "@/lib/audit/client"
import { DEMO_EVENTS } from "@/lib/audit/fixtures"
import { getPosted, subscribePosted } from "@/lib/audit/postEvent"
import { reasonLabel } from "@/lib/draft"
import { formatUsd } from "@/lib/hedge"

type State = { status: "loading" } | { status: "error" } | { status: "ok"; data: AuditResponse }

const LABELS: Record<AuditEvent["type"], string> = {
  group_detected: "Group detected",
  drift_alert: "Drift alert",
  explain_generated: "Explain generated",
  policy_decision: "Policy decision",
  draft_event: "Draft event",
}

const KIND_LABELS: Record<DraftEventKind, string> = {
  drafted: "Drafted",
  approved: "Approved",
  rejected: "Rejected",
  denied: "Denied",
}

const label = (e: AuditEvent) => (e.type === "draft_event" ? KIND_LABELS[e.kind] : LABELS[e.type])

function summary(e: AuditEvent): string {
  switch (e.type) {
    case "group_detected":
      return `${e.underlying}: spot ${formatUsd(e.spotNotionalUsd)}, perp short ${formatUsd(e.perpShortNotionalUsd)}`
    case "drift_alert":
      return `${e.underlying} drift ${e.driftPct.toFixed(2)}%`
    case "explain_generated":
      return `${e.underlying} explained (${e.source})`
    case "policy_decision":
      return `${e.action}: ${e.decision} (${e.reason})`
    case "draft_event":
      // The badge names the kind; the on-chain reason is a code, shown here as its label.
      return `${e.underlying} ${e.side} ${formatUsd(e.notionalUsd)} (${reasonLabel(e.reason)})`
  }
}

const time = (ts: string) => ts.slice(0, 19).replace("T", " ") + " UTC"

// This panel GETs /api/audit. Events posted from this page arrive through the shared store, so they
// show at once instead of waiting for the mirror node.
export function AuditLog() {
  const [state, setState] = useState<State>({ status: "loading" })
  const posted = useSyncExternalStore(subscribePosted, getPosted)

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/audit", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json() as Promise<AuditResponse>
      })
      .then(
        (data) => setState({ status: "ok", data }),
        () => {
          if (!controller.signal.aborted) setState({ status: "error" })
        },
      )
    return () => controller.abort()
  }, [])

  return (
    <section aria-labelledby="audit-heading" className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 id="audit-heading" className="text-lg font-medium">
          Audit log
        </h2>
        <Badge variant="outline">Testnet</Badge>
        {state.status === "ok" && (
          <Badge variant={state.data.configured ? "default" : "secondary"}>
            {state.data.configured ? "Live" : "Demo data"}
          </Badge>
        )}
      </div>
      {state.status === "loading" && <p role="status">Loading…</p>}
      {state.status === "error" && (
        <Alert variant="destructive" className="max-w-xl">
          <AlertTitle>Audit log unavailable</AlertTitle>
          <AlertDescription>The console keeps working without it.</AlertDescription>
        </Alert>
      )}
      {posted.failed && (
        <p className="text-sm text-muted-foreground" data-testid="audit-post-failed">
          The last event could not be recorded on Hedera. The console keeps working.
        </p>
      )}
      {state.status === "ok" && <Events data={state.data} posted={posted.items} />}
    </section>
  )
}

// Newest first; a posted event and the same event from the mirror node (same sequence number) show once.
function merge(posted: readonly AuditListItem[], listed: AuditListItem[]): AuditListItem[] {
  const bySeq = new Map<number, AuditListItem>()
  for (const item of [...listed, ...posted]) bySeq.set(item.sequenceNumber, item)
  return [...bySeq.values()].sort((a, b) => b.sequenceNumber - a.sequenceNumber)
}

function Events({ data, posted }: { data: AuditResponse; posted: readonly AuditListItem[] }) {
  const topicId = data.configured ? data.topicId : null
  const events: AuditListItem[] = data.configured ? merge(posted, data.events) : DEMO_EVENTS
  return (
    <>
      {topicId ? (
        <a
          href={hashscanTopicUrl(topicId)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Topic ${topicId} on HashScan`}
          className="text-sm underline"
        >
          Topic {topicId}
        </a>
      ) : (
        <p className="text-sm text-muted-foreground">No Hedera topic configured: showing demo events</p>
      )}
      {events.length === 0 ? (
        <p className="text-muted-foreground">No audit events yet.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {events.map((item) => (
            <li
              key={item.sequenceNumber}
              data-testid={`audit-event-${item.sequenceNumber}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm"
            >
              <time dateTime={item.envelope.ts} className="text-muted-foreground">
                {time(item.envelope.ts)}
              </time>
              <Badge variant="secondary">{label(item.envelope.event)}</Badge>
              <span>{summary(item.envelope.event)}</span>
              <span className="text-muted-foreground" title={item.consensusTimestamp ?? undefined}>
                #{item.sequenceNumber}
              </span>
              {topicId && (
                <a
                  href={hashscanTopicUrl(topicId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  HashScan topic
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
