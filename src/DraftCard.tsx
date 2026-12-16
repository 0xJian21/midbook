import { useEffect, useState, type ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DATA_SOURCE_LABEL, type DataSource } from "@/lib/demo"
import { describeDraft, ruleLine, type Draft, type DraftStatus } from "@/lib/draft"
import { pct, size } from "@/lib/format"
import { demoPreview, fetchExecutionPreview, type ExecutionPreview } from "@/lib/executionPreview"
import { formatUsd } from "@/lib/hedge"
import type { HedgeImpact } from "@/lib/hedgeImpact"
import { QUOTE_TITLE, fetchQuote, type QuoteState } from "@/lib/quote"

const STATUS_LABEL: Record<DraftStatus, string> = { drafted: "Intent stated", approved: "Approved", rejected: "Rejected" }
const STATUS_CLASS: Record<DraftStatus, string> = {
  drafted: "bg-status-drifting-bg text-status-drifting",
  approved: "bg-status-healthy-bg text-status-healthy",
  rejected: "bg-muted text-muted-foreground",
}

// All text is rendered as plain text. Approving only records the decision; nothing is sent anywhere.
export function DraftCard({
  draft: d,
  source,
  onApprove,
  onReject,
  actions,
  children,
  why,
  impact,
}: {
  draft: Draft
  // The intent in dollars for a 10% drop (chat intents); omitted where no spot balance is known.
  impact?: HedgeImpact | null
  source: DataSource
  // Why the intent was stated (the chat's drift reason plus any cited news source). Plain text.
  why?: string
  onApprove: () => void
  onReject: () => void
  // Extra buttons beside Approve / Reject (the chat's Adjust). Shown even for a denied intent.
  actions?: ReactNode
  // Shown under the card's text, e.g. the M7 execute step for an approved intent.
  children?: ReactNode
}) {
  const u = d.underlying
  const denied = d.decision.kind === "deny"
  // The demo-price size until the live testnet one arrives, and whenever it cannot be read. A denied intent never executes.
  const [live, setLive] = useState<ExecutionPreview | null>(null)
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- drops the previous intent's preview when the intent changes
    setLive(null)
    if (denied) return
    const ctl = new AbortController()
    fetchExecutionPreview(d, ctl.signal).then((p) => !ctl.signal.aborted && setLive(p))
    return () => ctl.abort()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- re-read only when the order fields change, not on every new draft object
  }, [d.market, d.side, d.size, d.notionalUsd, denied])
  const preview = live ?? demoPreview(d)
  return (
    <div className="min-w-0 space-y-3 rounded-2xl border border-raised bg-panel/60 p-4" data-testid={`draft-card-${u}`}>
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
        {describeDraft({ ...d, size: preview.size })}
      </p>
      {why && (
        <p className="break-words text-sm text-muted-foreground" data-testid={`draft-why-${u}`}>
          {why}
        </p>
      )}
      {impact && <ImpactLines u={u} i={impact} />}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-5">
        <Item label="Side" value={d.side === "sell" ? "Sell (add to short)" : "Buy (reduce-only)"} />
        <Item label="Size" value={`${size(preview.size)} ${d.market}`} testid={`draft-size-${u}`} />
        <Item label="Notional" value={formatUsd(d.notionalUsd)} />
        <Item label="Drift before" value={pct(d.driftBefore)} />
        <Item label="Drift after" value={pct(d.driftAfter)} testid={`draft-after-${u}`} />
      </dl>
      <p className="break-words text-sm text-muted-foreground" data-testid={`draft-price-${u}`}>
        {preview.source === "testnet"
          ? `Size at the live testnet price, ${formatUsd(preview.mid)} per ${d.market}, the price an order would use.`
          : `Size at the ${source === "demo" ? "demo" : "mark"} price, ${formatUsd(preview.mark)} per ${d.market}.${denied ? "" : live ? " The live testnet price is unavailable." : " Checking the live testnet price..."}`}
      </p>
      <p className={`break-words text-sm ${denied ? "text-destructive" : ""}`} data-testid={`draft-rule-${u}`}>
        {ruleLine(d.decision)}
      </p>
      <QuoteBlock key={`${u}-${d.size}`} underlying={u} size={d.size} source={source} />
      {d.decidedAt !== undefined && (
        <p className="text-sm text-muted-foreground" data-testid={`draft-decided-at-${u}`}>
          {new Date(d.decidedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}
        </p>
      )}
      {((d.status === "drafted" && !denied) || actions) && (
        <div className="flex flex-wrap gap-2">
          {d.status === "drafted" && !denied && (
            <>
              <Button className="h-9 rounded-full px-5" onClick={onApprove} data-testid={`draft-approve-${u}`}>
                Approve
              </Button>
              <Button className="h-9 rounded-full px-4" variant="outline" onClick={onReject} data-testid={`draft-reject-${u}`}>
                Reject
              </Button>
            </>
          )}
          {actions}
        </div>
      )}
      <p className="text-sm text-muted-foreground" data-testid={`draft-footer-${u}`}>
        {denied ? "Nothing is sent to the exchange." : "Approve in the app or Telegram. One single-use key unlocks one testnet order; nothing is sent until you place it."}
      </p>
      {children}
    </div>
  )
}

const signed = (n: number) => `${n < 0 ? "−" : "+"}${formatUsd(Math.abs(n))}`

function ImpactLines({ u, i }: { u: string; i: HedgeImpact }) {
  return (
    <ul className="space-y-1 rounded-xl border border-raised bg-background/40 p-3 text-sm" data-testid={`draft-impact-${u}`}>
      <li>
        You hold {size(i.holdCoins)} {u} ({formatUsd(i.holdUsd)}).
      </li>
      <li>
        If {u} drops {i.dropPct}%, you lose <span className="font-medium text-destructive">{formatUsd(i.spotLoss)}</span>.
      </li>
      <li>
        After this order the perp short pays <span className="font-medium text-status-healthy">{signed(i.shortPays)}</span>.
      </li>
      <li className="font-medium" data-testid={`draft-impact-net-${u}`}>
        Net: {signed(i.net)}
      </li>
    </ul>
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

// Read-only Uniswap price check for the spot side. A failure only affects this block.
function QuoteBlock({ underlying: u, size: amount, source }: { underlying: string; size: number; source: DataSource }) {
  const [state, setState] = useState<QuoteState>({ status: "loading" })
  useEffect(() => {
    let live = true
    fetchQuote(u, amount).then((s) => live && setState(s))
    return () => {
      live = false
    }
  }, [u, amount])

  let body: string
  if (state.status === "loading") body = "Checking the spot price..."
  else if (state.status === "no_pool") body = `No Uniswap pool is configured for ${u}, so there is no spot price check.`
  else if (state.status === "failed") body = "The Uniswap price check is unavailable right now. The intent is unaffected."
  else {
    const q = state.quote
    body = `Selling ${q.amountIn} ${u} spot is about ${formatUsd(Number(q.amountOutUsdc))} (${formatUsd(q.usdcPerUnit)} per ${u}).`
  }
  return (
    <div className="min-w-0 space-y-1 rounded-md bg-muted/50 p-3 text-sm" data-testid={`draft-quote-${u}`}>
      <p className="font-medium">{QUOTE_TITLE}</p>
      <p className="break-words" data-testid={`draft-quote-text-${u}`}>
        {body}
      </p>
      {state.status === "ok" && (
        <p className="break-words text-muted-foreground" data-testid={`draft-quote-meta-${u}`}>
          {state.quote.source}, {state.quote.chain}, {state.quote.pool}, {new Date(state.quote.quotedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "medium" })}. A price check only, not an offer to swap.{source === "demo" ? " Live Ethereum price, not from the demo marks." : ""}
        </p>
      )}
    </div>
  )
}
