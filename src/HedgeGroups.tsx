import { useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { FileText, Info, Sparkles } from "lucide-react"
import { DraftCard } from "@/DraftCard"
import { ExecutePanel } from "@/ExecutePanel"
import { ExplainPanel, type ExplainState } from "@/ExplainPanel"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { isSmallBalance, isSmallPerp } from "@/lib/dust"
import type { DataSource } from "@/lib/demo"
import { decideAndEmit, draftHedgeFix, type Draft, type OnDraftEvent } from "@/lib/draft"
import { loadDrafts, saveDrafts } from "@/lib/draftStore"
import { approvalLost, approvalRecorded, getPosted, subscribePosted } from "@/lib/audit/postEvent"
import { buildExplainInput, templateExplanation, type ExplainInput, type Explanation } from "@/lib/explain"
import { dash, pct, signedUsd, size } from "@/lib/format"
import {
  DRIFT_ALERT_PCT,
  LIQ_DISTANCE_ALERT_PCT,
  formatPrice,
  formatUsd,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  type HedgeGroup,
  type Market,
} from "@/lib/hedge"

const LIQ_ABSURD_NOTE =
  "Liq. distance above 1,000% usually means a portfolio-margin account, where the liquidation price is computed for the whole account, not this one leg."

// The wrapper is the one horizontal scroller (the Table's own container stops clipping), so the page
// never grows with the table. The name column stays pinned on a solid surface.
const SCROLL = "min-w-0 max-w-full overflow-x-auto [&_[data-slot=table-container]]:overflow-visible"
// The sticky cell is opaque, so it takes the row's hover tint as a solid mix. Below lg the table can scroll
// sideways, so a hairline separates the pinned column from the cells sliding under it.
const STICKY =
  "sticky left-0 z-10 bg-background [tr:hover>&]:bg-[color-mix(in_oklab,var(--muted)_50%,var(--background))] max-lg:shadow-[inset_-1px_0_0_var(--border)]"

const orDash = <T,>(v: number | null, f: (v: number) => T) => (v === null ? dash : f(v))

async function requestExplanation(
  input: ExplainInput,
  signal: AbortSignal,
): Promise<Explanation & { model?: string }> {
  const res = await fetch("/api/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input }),
    signal,
  })
  if (!res.ok) throw new Error(`Explain service returned HTTP ${res.status}`)
  return res.json()
}

type Account = Parameters<typeof buildExplainInput>[1]

export function HedgeGroups({
  groups,
  account,
  source,
  showSmall,
  markets,
  scope,
  onDraftEvent = () => {},
}: {
  groups: HedgeGroup[]
  account: Account
  source: DataSource
  showSmall: boolean
  markets: Record<string, Market>
  // Address (or "demo") that decided drafts are stored under.
  scope: string
  onDraftEvent?: OnDraftEvent
}) {
  const [explain, setExplain] = useState<ExplainState | null>(null)
  // Re-render when a drafted intent's approval token arrives.
  useSyncExternalStore(subscribePosted, getPosted)
  const [drafts, setDrafts] = useState(() => loadDrafts(scope))
  // Optional fixed notional for new intents, so a deploy with the testnet signer can state a ~$15 one
  // instead of the full drift gap (usually over the $500 cap). M6 still checks it.
  const [orderSize, setOrderSize] = useState("")
  const controller = useRef<AbortController | null>(null)

  function explainGroup(g: HedgeGroup) {
    controller.current?.abort()
    const c = (controller.current = new AbortController())
    const input = buildExplainInput(g, account)
    setExplain({ underlying: g.underlying, status: "loading" })
    requestExplanation(input, c.signal).then(
      ({ model, ...explanation }) =>
        setExplain({ underlying: g.underlying, status: "done", explanation, model, unreachable: false }),
      () => {
        if (c.signal.aborted) return
        setExplain({
          underlying: g.underlying,
          status: "done",
          explanation: templateExplanation(input),
          unreachable: true,
        })
      },
    )
  }

  function commit(next: Record<string, Draft>) {
    setDrafts(next)
    saveDrafts(scope, next)
  }

  function draftGroup(g: HedgeGroup) {
    const fixed = Number(orderSize) > 0 ? Number(orderSize) : undefined
    const draft = draftHedgeFix(g, undefined, undefined, Date.now(), fixed)
    if (!draft) return
    commit({ ...drafts, [g.underlying]: draft })
    onDraftEvent({ type: "drafted", draft })
  }

  function decideDraft(draft: Draft, to: "approved" | "rejected") {
    commit({ ...drafts, [draft.underlying]: decideAndEmit(draft, to, Date.now(), onDraftEvent) })
  }

  const hedged = groups.filter((g) => g.hedged)
  const ungrouped = groups.filter((g) => !g.hedged)
  if (groups.length === 0) return null
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Hedge groups</h2>
      {hedged.length === 0 ? (
        <p className="text-muted-foreground">No spot + perp short pairs.</p>
      ) : (
        <div className={SCROLL} data-testid="hedge-groups-table">
        <Table className="[&_td]:px-1 [&_th]:px-1">
          <TableHeader>
            <TableRow>
              <TableHead className={STICKY}>Underlying</TableHead>
              <TableHead className="text-right">Spot</TableHead>
              <TableHead className="text-right">Perp short</TableHead>
              <TableHead className="text-right">Drift</TableHead>
              <TableHead className="text-right">Funding / h</TableHead>
              <TableHead className="text-right">Funding / year</TableHead>
              <TableHead className="text-right">Funding received</TableHead>
              <TableHead className="text-right">Mark</TableHead>
              <TableHead className="text-right">Liq. price</TableHead>
              <TableHead className="text-right">Liq. distance</TableHead>
              <TableHead className="w-[5.5rem]" aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {hedged.map((g) => (
              <GroupRow
                key={g.underlying}
                g={g}
                busy={explain?.status === "loading" && explain.underlying === g.underlying}
                onExplain={() => explainGroup(g)}
                drafting={drafts[g.underlying]?.status === "drafted"}
                onDraft={() => draftGroup(g)}
              />
            ))}
          </TableBody>
        </Table>
        </div>
      )}
      {hedged.some((g) => isLiqDistanceAbsurd(g.liqDistance)) && (
        <p className="text-sm text-muted-foreground" data-testid="liq-footnote">
          {LIQ_ABSURD_NOTE}
        </p>
      )}
      {hedged.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <label htmlFor="intent-notional" className="font-medium">
            Testnet order size (USD)
          </label>
          <Input
            id="intent-notional"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            placeholder="full drift"
            aria-describedby="intent-notional-help"
            className="h-8 w-28"
            value={orderSize}
            onChange={(e) => setOrderSize(e.target.value)}
            data-testid="intent-notional"
          />
          <span id="intent-notional-help" className="text-muted-foreground">
            Optional. New intents use this notional instead of the full drift gap, still checked by M6.
          </span>
        </div>
      )}
      {explain && <ExplainPanel state={explain} source={source} />}
      {Object.values(drafts)
        .filter((d) => hedged.some((g) => g.underlying === d.underlying))
        .map((d) => (
        <DraftCard
          key={d.underlying}
          draft={d}
          source={source}
          onApprove={() => decideDraft(d, "approved")}
          onReject={() => decideDraft(d, "rejected")}
        >
          {d.status === "drafted" && d.decision.kind === "allow" && approvalLost(d.id) && (
            <p className="text-sm text-muted-foreground" data-testid={`draft-restate-${d.underlying}`}>
              The approval token is missing (page reloaded or the post failed). State the intent again to approve it.
            </p>
          )}
          {d.status === "approved" && d.decision.kind === "allow" &&
            (approvalRecorded(d.id) ? (
              <ExecutePanel draft={d} source={source} />
            ) : (
              <p className="text-sm text-muted-foreground" data-testid={`draft-unrecorded-${d.underlying}`}>
                The server did not record this approval, so Execute is unavailable. State the intent again.
              </p>
            ))}
        </DraftCard>
      ))}

      {ungrouped.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-medium">Ungrouped legs</h3>
          <p className="text-sm text-muted-foreground">
            No matching perp short / spot leg, so no drift is computed.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Underlying</TableHead>
                <TableHead>Leg</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead className="text-right">Notional</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ungrouped.map((g) => (
                <UngroupedRows key={g.underlying} g={g} showSmall={showSmall} markets={markets} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}

function GroupRow({
  g,
  busy,
  onExplain,
  drafting,
  onDraft,
}: {
  g: HedgeGroup
  busy: boolean
  onExplain: () => void
  drafting: boolean
  onDraft: () => void
}) {
  const u = g.underlying
  const alert = isDriftAlert(g.drift)
  const liqAlert = isLiqAlert(g.liqDistance)
  const liqPx = g.perp?.liquidationPx ?? null
  return (
    <TableRow data-testid={`group-${u}`}>
      <TableCell className={STICKY}>{u}</TableCell>
      <TableCell className="text-right">
        {size(Number(g.spot?.total))}
        <div className="text-muted-foreground">{orDash(g.spotNotional, formatUsd)}</div>
      </TableCell>
      <TableCell className="text-right">
        {size(Math.abs(Number(g.perp?.szi)))}
        <div className="text-muted-foreground">{formatUsd(g.perpShortNotional)}</div>
      </TableCell>
      <TableCell className="text-right">
        <span data-testid={`drift-${u}`}>{orDash(g.drift, (d) => pct(d))}</span>{" "}
        {alert ? (
          <Badge variant="destructive" data-testid={`drift-badge-${u}`} title={`Drift above ${DRIFT_ALERT_PCT}%`}>
            Drifted
          </Badge>
        ) : (
          g.drift !== null && (
            <Badge variant="outline" title={`Drift within ${DRIFT_ALERT_PCT}%`}>
              Hedged
            </Badge>
          )
        )}
        {g.drift !== null && Number(g.drift.toFixed(2)) !== 0 && (
          <div className="text-xs text-muted-foreground" data-testid={`drift-direction-${u}`}>
            {g.drift > 0 ? "under-hedged" : "over-hedged"}
          </div>
        )}
      </TableCell>
      <TableCell className="text-right" data-testid={`funding-hourly-${u}`}>
        {orDash(g.fundingHourlyPct, (f) => pct(f, 5))}
      </TableCell>
      <TableCell className="text-right" data-testid={`funding-annual-${u}`}>
        {orDash(g.fundingAnnualPct, (f) => pct(f))}
      </TableCell>
      <TableCell
        className={`text-right ${g.fundingReceivedUsd !== null && g.fundingReceivedUsd < 0 ? "text-destructive" : "text-green-600"}`}
        data-testid={`funding-cum-${u}`}
      >
        {orDash(g.fundingReceivedUsd, signedUsd)}
      </TableCell>
      <TableCell className="text-right">{orDash(g.mark, formatPrice)}</TableCell>
      <TableCell className="text-right">
        {liqPx === null ? dash : formatPrice(Number(liqPx))}
      </TableCell>
      <TableCell className="text-right">
        <span data-testid={`liq-distance-${u}`}>{orDash(g.liqDistance, (d) => pct(d))}</span>{" "}
        {isLiqDistanceAbsurd(g.liqDistance) && (
          <span title={LIQ_ABSURD_NOTE} data-testid={`liq-note-${u}`}>
            <Info aria-label="Liq. distance note" className="inline size-4" />
          </span>
        )}
        {liqAlert && (
          <div>
            <Badge variant="destructive" data-testid={`liq-badge-${u}`} title={`Liq. distance under ${LIQ_DISTANCE_ALERT_PCT}%`}>
              Near liquidation
            </Badge>
          </div>
        )}
      </TableCell>
      <TableCell className="w-[5.5rem]">
        <RowActions>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={busy}
            onClick={onExplain}
            data-testid={`explain-${u}`}
            aria-label={busy ? "Explaining…" : "Explain"}
            title={busy ? "Explaining…" : "Explain"}
          >
            <Sparkles />
          </Button>
          {alert && (
            <Button
              variant="outline"
              size="icon-sm"
              disabled={drafting}
              onClick={onDraft}
              data-testid={`draft-btn-${u}`}
              aria-label="State intent"
              title="State intent"
            >
              <FileText />
            </Button>
          )}
        </RowActions>
      </TableCell>
    </TableRow>
  )
}

/**
 * Fixed-width actions column: sized for two icon buttons, never wraps or grows.
 * Each child is an icon-only `<Button size="icon-sm">` with an `aria-label` and a `title`.
 */
function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex w-[4.5rem] flex-nowrap justify-end gap-1">{children}</div>
}

function UngroupedRows({ g, showSmall, markets }: { g: HedgeGroup; showSmall: boolean; markets: Record<string, Market> }) {
  const u = g.underlying
  const spot = g.spot && (showSmall || !isSmallBalance(g.spot, markets)) ? g.spot : undefined
  const perp = g.perp && (showSmall || !isSmallPerp(g.perp)) ? g.perp : undefined
  const perpSide = perp && Number(perp.szi) < 0 ? "Perp short" : "Perp long"
  return (
    <>
      {spot && (
        <TableRow data-testid={`ungrouped-${u}`}>
          <TableCell>{u}</TableCell>
          <TableCell>Spot</TableCell>
          <TableCell className="text-right">{size(Number(spot.total))}</TableCell>
          <TableCell className="text-right">{orDash(g.spotNotional, formatUsd)}</TableCell>
        </TableRow>
      )}
      {perp && (
        <TableRow data-testid={`ungrouped-${u}`}>
          <TableCell>{u}</TableCell>
          <TableCell>{perpSide}</TableCell>
          <TableCell className="text-right">{size(Math.abs(Number(perp.szi)))}</TableCell>
          <TableCell className="text-right">
            {formatUsd(Math.abs(Number(perp.positionValue)))}
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
