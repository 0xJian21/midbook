import { useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { ChevronDown, FileText, Info, Sparkles } from "lucide-react"
import { DraftCard } from "@/DraftCard"
import { ExecutePanel } from "@/ExecutePanel"
import { ExplainPanel, type ExplainState } from "@/ExplainPanel"
import { DetailSheet, InlineDetail } from "@/PositionDetail"
import { StatusChip } from "@/StatusChip"
import { TokenIcon } from "@/TokenIcon"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { DataSource } from "@/lib/demo"
import { decideAndEmit, draftHedgeFix, type Draft, type OnDraftEvent } from "@/lib/draft"
import { loadDrafts, saveDrafts } from "@/lib/draftStore"
import { approvalLost, approvalRecorded, getPosted, subscribePosted } from "@/lib/audit/postEvent"
import { buildExplainInput, templateExplanation } from "@/lib/explain"
import { requestExplanation } from "@/lib/explainClient"
import { compactMoney, dash, heroSignedUsd, pct, size } from "@/lib/format"
import { DRIFT_ALERT_PCT, isDriftAlert, isLiqDistanceAbsurd, LIQ_DISTANCE_ALERT_PCT, type HedgeGroup } from "@/lib/hedge"
import { groupStatus, legsText, type Coverage, type PortfolioRow } from "@/lib/portfolioRows"
import type { History, Range } from "@/lib/history"
import { useIsWide } from "@/lib/useIsWide"

const LIQ_ABSURD_NOTE =
  "Liq. distance above 1,000% usually means a portfolio-margin account, where the liquidation price is computed for the whole account, not this one leg."

const GRID =
  "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1fr)_4.5rem_minmax(0,1fr)_4rem_minmax(0,1.3fr)_6.75rem]"

type Account = Parameters<typeof buildExplainInput>[1]

// The perp row carries the facts (entry, liq, funding); a group without one falls back to its spot row.
const rowFor = (rows: PortfolioRow[], g: HedgeGroup) =>
  rows.find((r) => r.coin === g.underlying && (r.kind === "short" || r.kind === "long")) ?? rows.find((r) => r.coin === g.underlying && r.kind === "spot")

// Spot over perp, both scaled to the larger leg, so an under-hedge shows without reading a number.
function LegsBar({ g }: { g: HedgeGroup }) {
  const spot = g.spotNotional ?? 0
  const top = Math.max(spot, g.perpShortNotional)
  const w = (v: number) => `${top === 0 ? 0 : (v / top) * 100}%`
  return (
    <div className="min-w-0 space-y-1" data-testid={`legs-bar-${g.underlying}`}>
      <div className="space-y-0.5" aria-hidden="true">
        <div className="h-1 rounded-full bg-long" style={{ width: w(spot) }} />
        <div className="h-1 rounded-full bg-short" style={{ width: w(g.perpShortNotional) }} />
      </div>
      <p className="num flex flex-wrap gap-x-1 text-meta text-muted-foreground">
        <span className="whitespace-nowrap">
          {size(Number(g.spot?.total ?? 0))} · {compactMoney(g.spotNotional)} /
        </span>
        <span className="whitespace-nowrap">
          {size(Math.abs(Number(g.perp?.szi ?? 0)))} · {compactMoney(g.perpShortNotional)}
        </span>
      </p>
    </div>
  )
}

// Coverage ring: the arc takes the status colour only once drift is past the threshold.
function CoverageRing({ drift }: { drift: number | null }) {
  if (drift === null) return <span className="num text-num">{dash}</span>
  const covered = Math.max(0, Math.min(100, 100 - drift))
  const r = 8
  const c = 2 * Math.PI * r
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden="true">
        <circle cx="10" cy="10" r={r} fill="none" strokeWidth="3" className="stroke-raised" />
        <circle
          cx="10"
          cy="10"
          r={r}
          fill="none"
          strokeWidth="3"
          strokeDasharray={`${(covered / 100) * c} ${c}`}
          className={isDriftAlert(drift) ? "stroke-status-drifting" : "stroke-long"}
        />
      </svg>
      <span className="num text-num">{covered.toFixed(0)}%</span>
    </span>
  )
}

function OrderSize({ u, value, onChange }: { u: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5" role="group" aria-label="Draft hedge order size">
      <label htmlFor={`intent-notional-${u}`} className="caps-label block">
        Order size (USD)
      </label>
      <Input
        id={`intent-notional-${u}`}
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        placeholder="full drift"
        aria-describedby={`intent-notional-help-${u}`}
        className="h-8 w-32"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid="intent-notional"
      />
      <p id={`intent-notional-help-${u}`} className="text-meta text-muted-foreground">
        Leave blank to close the full drift. Your Permissions caps still apply.
      </p>
    </div>
  )
}

export function HedgeGroups({
  groups,
  rows,
  coverage,
  history,
  range,
  account,
  source,
  scope,
  onDraftEvent = () => {},
}: {
  groups: HedgeGroup[]
  rows: PortfolioRow[]
  coverage: Map<string, Coverage>
  history: History | null
  range: Range
  account: Account
  source: DataSource
  // Address (or "demo") that decided drafts are stored under.
  scope: string
  onDraftEvent?: OnDraftEvent
}) {
  const [explain, setExplain] = useState<ExplainState | null>(null)
  // Re-render when a drafted intent's approval token arrives.
  useSyncExternalStore(subscribePosted, getPosted)
  const [drafts, setDrafts] = useState(() => loadDrafts(scope))
  // Optional fixed notional per group for new intents, instead of the full drift gap.
  const [orderSizes, setOrderSizes] = useState<Record<string, string>>({})
  const [open, setOpen] = useState<string | null>(null)
  const wide = useIsWide()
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
    const fixed = Number(orderSizes[g.underlying]) > 0 ? Number(orderSizes[g.underlying]) : undefined
    const draft = draftHedgeFix(g, undefined, undefined, Date.now(), fixed)
    if (!draft) return
    commit({ ...drafts, [g.underlying]: draft })
    onDraftEvent({ type: "drafted", draft })
  }

  function decideDraft(draft: Draft, to: "approved" | "rejected") {
    // oxlint-disable-next-line react/purity -- runs on click, not during render
    commit({ ...drafts, [draft.underlying]: decideAndEmit(draft, to, Date.now(), onDraftEvent) })
  }

  const hedged = groups.filter((g) => g.hedged)
  const sheetGroup = wide ? undefined : hedged.find((g) => g.underlying === open)
  const sheetRow = sheetGroup && rowFor(rows, sheetGroup)
  const extra = (g: HedgeGroup) => (
    <OrderSize u={g.underlying} value={orderSizes[g.underlying] ?? ""} onChange={(v) => setOrderSizes((o) => ({ ...o, [g.underlying]: v }))} />
  )
  const item = (g: HedgeGroup) => {
    const props = {
      g,
      row: rowFor(rows, g),
      busy: explain?.status === "loading" && explain.underlying === g.underlying,
      onExplain: () => explainGroup(g),
      drafting: drafts[g.underlying]?.status === "drafted",
      onDraft: () => draftGroup(g),
    }
    return wide ? (
      <GroupRow key={g.underlying} {...props} open={open === g.underlying} onToggle={() => setOpen(open === g.underlying ? null : g.underlying)}>
        {rowFor(rows, g) && <InlineDetail row={rowFor(rows, g)!} coverage={coverage.get(g.underlying)} history={history} range={range} extra={extra(g)} />}
      </GroupRow>
    ) : (
      <GroupCard key={g.underlying} {...props} onOpen={() => setOpen(g.underlying)} />
    )
  }
  if (groups.length === 0) return null
  return (
    <section className="space-y-4" aria-label="Hedge groups">
      <div className={wide ? "card overflow-hidden" : ""}>
        <h2 className="px-1 pb-2 text-title font-semibold lg:px-6 lg:pt-5">Hedge groups</h2>
        {hedged.length === 0 ? (
          <p className="card p-4 text-body text-muted-foreground">No spot + perp short pairs.</p>
        ) : (
          <div data-testid="hedge-groups-table">
            <div className={`hidden gap-x-3 border-b border-hairline px-4 py-2 caps-label lg:grid ${GRID}`} aria-hidden="true">
              <span>Pair</span>
              <span>Legs</span>
              <span>Net delta</span>
              <span>Coverage</span>
              <span>Carry / day</span>
              <span>Liq. dist.</span>
              <span>Status</span>
              <span />
            </div>
            <div className="max-lg:space-y-3">{hedged.map(item)}</div>
          </div>
        )}
      </div>
      {hedged.some((g) => isLiqDistanceAbsurd(g.liqDistance)) && (
        <p className="text-body text-muted-foreground" data-testid="liq-footnote">
          {LIQ_ABSURD_NOTE}
        </p>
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

      {sheetGroup && sheetRow && (
        <DetailSheet row={sheetRow} coverage={coverage.get(sheetGroup.underlying)} history={history} range={range} extra={extra(sheetGroup)} onClose={() => setOpen(null)} />
      )}
    </section>
  )
}

type ItemProps = {
  g: HedgeGroup
  row: PortfolioRow | undefined
  busy: boolean
  onExplain: () => void
  drafting: boolean
  onDraft: () => void
}

const netDelta = (g: HedgeGroup) => (g.spotNotional === null ? null : g.spotNotional - g.perpShortNotional)

function Status({ g }: { g: HedgeGroup }) {
  const s = groupStatus(g)
  if (!s) return <span title="Not enough data to judge this position.">{dash}</span>
  const title = s.status === "breached" ? `Liq. distance under ${LIQ_DISTANCE_ALERT_PCT}%` : s.status === "drifting" ? `Drift above ${DRIFT_ALERT_PCT}%` : `Drift within ${DRIFT_ALERT_PCT}%`
  return (
    <span className="flex min-w-0 flex-col items-start gap-1">
      <StatusChip status={s.status} testId={`status-${g.underlying}`} />
      <span className="text-meta text-muted-foreground" title={title} data-testid={`status-reason-${g.underlying}`}>
        {s.reason}
      </span>
    </span>
  )
}

function Pair({ g }: { g: HedgeGroup }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <TokenIcon coin={g.underlying} className="size-7" />
      <span className="min-w-0">
        <span className="block text-body font-semibold">{g.underlying}</span>
        <span className="block truncate text-meta text-muted-foreground">{legsText(g)} · Hyperliquid</span>
      </span>
    </span>
  )
}

function GroupRow({ g, row, busy, onExplain, drafting, onDraft, open, onToggle, children }: ItemProps & { open: boolean; onToggle: () => void; children: ReactNode }) {
  const u = g.underlying
  const delta = netDelta(g)
  return (
    <div data-testid={`group-${u}`} className="border-b border-hairline last:border-b-0">
      <div
        data-testid="hedge-group-row"
        onClick={onToggle}
        className={`grid min-h-[52px] cursor-pointer items-center gap-x-3 px-4 py-2 transition-colors hover:bg-raised ${open ? "bg-raised" : ""} ${GRID}`}
      >
        <Pair g={g} />
        <LegsBar g={g} />
        <span className="min-w-0">
          <span className="num block text-num">{delta === null ? dash : heroSignedUsd(delta)}</span>
          <span className="block text-meta text-muted-foreground whitespace-nowrap">
            <span data-testid={`drift-${u}`}>{g.drift === null ? dash : pct(g.drift)}</span> drift
            {g.drift !== null && Number(g.drift.toFixed(2)) !== 0 && <span data-testid={`drift-direction-${u}`} className="sr-only">{g.drift > 0 ? "under-hedged" : "over-hedged"}</span>}
          </span>
        </span>
        <CoverageRing drift={g.drift} />
        <span className="num text-num">{row?.carryPerDayUsd == null ? dash : `${row.carryPerDayUsd >= 0 ? "+" : "−"}${compactMoney(Math.abs(row.carryPerDayUsd))}`}</span>
        <span className="num text-num">
          <span data-testid={`liq-distance-${u}`}>{g.liqDistance === null ? dash : pct(g.liqDistance)}</span>
          {isLiqDistanceAbsurd(g.liqDistance) && (
            <span title={LIQ_ABSURD_NOTE} data-testid={`liq-note-${u}`}>
              <Info aria-label="Liq. distance note" className="ml-1 inline size-3.5" />
            </span>
          )}
        </span>
        <Status g={g} />
        <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Actions u={u} g={g} busy={busy} onExplain={onExplain} drafting={drafting} onDraft={onDraft} />
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={open}
            aria-label={open ? "Hide details" : "Details"}
            title="Details"
            onClick={onToggle}
            data-testid="hedge-group-expand"
          >
            <ChevronDown className={`transition-transform duration-[180ms] motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
          </Button>
        </span>
      </div>
      {open && <div className="animate-in fade-in slide-in-from-top-1 duration-[180ms] motion-reduce:animate-none" data-testid={`group-detail-${u}`}>{children}</div>}
    </div>
  )
}

// Explain, and Draft hedge once the group has drifted. Each is icon-only with a tooltip.
function Actions({ u, g, busy, onExplain, drafting, onDraft }: { u: string; g: HedgeGroup; busy: boolean; onExplain: () => void; drafting: boolean; onDraft: () => void }) {
  return (
    <>
      <Button variant="ghost" size="icon" disabled={busy} onClick={onExplain} data-testid={`explain-${u}`} aria-label={busy ? "Explaining…" : "Explain"} title={busy ? "Explaining…" : "Explain"}>
        <Sparkles />
      </Button>
      {isDriftAlert(g.drift) && (
        <Button variant="ghost" size="icon" disabled={drafting} onClick={onDraft} data-testid={`draft-btn-${u}`} aria-label="Draft hedge" title="Draft hedge">
          <FileText />
        </Button>
      )}
    </>
  )
}

// 390px: a card per group, so nothing scrolls sideways. Tap opens the detail sheet.
function GroupCard({ g, row, busy, onExplain, drafting, onDraft, onOpen }: ItemProps & { onOpen: () => void }) {
  const u = g.underlying
  const delta = netDelta(g)
  const s = groupStatus(g)
  return (
    <div data-testid={`group-${u}`}>
      <div data-testid="hedge-group-card" className="card min-w-0 space-y-3 p-4">
        <button type="button" onClick={onOpen} className="block w-full min-w-0 space-y-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={`${u} details`}>
          <span className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <TokenIcon coin={u} className="size-7" />
              <span className="text-body font-semibold">{u}</span>
            </span>
            {s ? <StatusChip status={s.status} testId={`status-${u}`} /> : <span>{dash}</span>}
          </span>
          <LegsBar g={g} />
          <span className="grid grid-cols-3 gap-2">
            <span className="min-w-0">
              <span className="block text-meta text-muted-foreground">Net delta</span>
              <span className="num block text-num">{delta === null ? dash : heroSignedUsd(delta)}</span>
            </span>
            <span className="min-w-0">
              <span className="block text-meta text-muted-foreground">Coverage</span>
              <CoverageRing drift={g.drift} />
            </span>
            <span className="min-w-0">
              <span className="block text-meta text-muted-foreground">Carry / day</span>
              <span className="num block text-num">{row?.carryPerDayUsd == null ? dash : `${row.carryPerDayUsd >= 0 ? "+" : "−"}${compactMoney(Math.abs(row.carryPerDayUsd))}`}</span>
            </span>
          </span>
          {s && <span className="block text-meta text-muted-foreground">{s.reason}</span>}
        </button>
        <div className="flex gap-1 border-t border-hairline pt-2">
          <Actions u={u} g={g} busy={busy} onExplain={onExplain} drafting={drafting} onDraft={onDraft} />
        </div>
      </div>
    </div>
  )
}
