import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DATA_SOURCE_LABEL, type DataSource } from "@/lib/demo"
import { describeDraft, ruleLine, type Draft, type DraftStatus } from "@/lib/draft"
import { pct, size } from "@/lib/format"
import { formatUsd } from "@/lib/hedge"

const STATUS_LABEL: Record<DraftStatus, string> = { drafted: "Intent stated", approved: "Approved", rejected: "Rejected" }
const STATUS_CLASS: Record<DraftStatus, string> = {
  drafted: "bg-amber-100 text-amber-900",
  approved: "bg-green-600 text-white",
  rejected: "bg-muted text-muted-foreground",
}

// All text is rendered as plain text. Approving only records the decision; nothing is sent anywhere.
export function DraftCard({
  draft: d,
  source,
  onApprove,
  onReject,
  children,
}: {
  draft: Draft
  source: DataSource
  onApprove: () => void
  onReject: () => void
  // Shown under the card's text, e.g. the M7 execute step for an approved intent.
  children?: ReactNode
}) {
  const u = d.underlying
  const denied = d.decision.kind === "deny"
  return (
    <div className="min-w-0 space-y-3 rounded-md border p-4" data-testid={`draft-card-${u}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">Intent: {u}</h3>
        <Badge className={STATUS_CLASS[d.status]} data-testid={`draft-status-${u}`}>
          {STATUS_LABEL[d.status]}
        </Badge>
        <span className="text-sm text-muted-foreground" data-testid={`draft-source-${u}`}>
          {DATA_SOURCE_LABEL[source]}
        </span>
      </div>
      <p className="break-words" data-testid={`draft-summary-${u}`}>
        {describeDraft(d)}
      </p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
        <Item label="Side" value={d.side === "sell" ? "Sell (add to short)" : "Buy (reduce-only)"} />
        <Item label="Size" value={`${size(d.size)} ${d.market}`} testid={`draft-size-${u}`} />
        <Item label="Notional" value={formatUsd(d.notionalUsd)} />
        <Item label="Drift before" value={pct(d.driftBefore)} />
        <Item label="Drift after" value={pct(d.driftAfter)} testid={`draft-after-${u}`} />
      </dl>
      <p className={`break-words text-sm ${denied ? "text-destructive" : ""}`} data-testid={`draft-rule-${u}`}>
        {ruleLine(d.decision)}
      </p>
      {d.decidedAt !== undefined && (
        <p className="text-sm text-muted-foreground" data-testid={`draft-decided-at-${u}`}>
          {new Date(d.decidedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}
        </p>
      )}
      {d.status === "drafted" && (
        <div className="flex flex-wrap gap-2">
          {!denied && (
            <Button size="sm" onClick={onApprove} data-testid={`draft-approve-${u}`}>
              Approve
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onReject} data-testid={`draft-reject-${u}`}>
            Reject
          </Button>
        </div>
      )}
      <p className="text-sm text-muted-foreground" data-testid={`draft-footer-${u}`}>
        {denied ? "Nothing is sent to the exchange." : "Approving records your decision only. Nothing is sent to the exchange."}
      </p>
      {children}
    </div>
  )
}

function Item({ label, value, testid }: { label: string; value: string; testid?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium" data-testid={testid}>
        {value}
      </dd>
    </div>
  )
}
