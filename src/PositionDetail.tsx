import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react"
import { Link } from "react-router"
import { AlertTriangle, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Unavailable } from "@/Unavailable"
import { dash, money, pct, signedMoney, signedUsd, size, toneOf, unsignedPct } from "@/lib/format"
import { formatPrice, formatUsd, isLiqAlert, isLiqDistanceAbsurd } from "@/lib/hedge"
import { netPnl, strategyComponents, type History, type Range } from "@/lib/history"
import type { Coverage, PortfolioRow } from "@/lib/portfolioRows"

// The CTA only fills the chat box: the text is for the user to read and send.
const askText = (r: PortfolioRow) =>
  r.kind === "spot" ? `Hedge my ${r.coin} spot with a ${r.coin} perp short.` : `Check my ${r.coin} hedge: drift, funding and liquidation distance.`

function Fact({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] tracking-wider text-snapshot-label uppercase">{label}</dt>
      <dd className="font-figure text-sm break-words" data-testid={testId}>
        {children}
      </dd>
    </div>
  )
}

const direction = (carry: number | null) => (carry === null || carry === 0 ? null : carry > 0 ? "you receive" : "you pay")

function Body({ row, coverage, history, range }: { row: PortfolioRow; coverage: Coverage | undefined; history: History | null; range: Range }) {
  const perp = row.kind === "long" || row.kind === "short"
  const change = row.entryPx && row.markPx !== null ? ((row.markPx - row.entryPx) / row.entryPx) * 100 : null
  const net = history === null || row.kind === "cash" ? null : netPnl(strategyComponents(history, range, row.coin))
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <Fact label="Size">{size(row.size)} {row.coin}</Fact>
        <Fact label="Notional">{money(row.valueUsd)}</Fact>
        {perp ? (
          <>
            <Fact label="Entry → mark" testId="pf-d-entry">
              {row.entryPx === null ? dash : formatPrice(row.entryPx)} → {row.markPx === null ? dash : formatPrice(row.markPx)}
              {change !== null && <span className="block text-xs text-muted-foreground">{pct(change)} since entry</span>}
            </Fact>
            <Fact label="Leverage">{row.leverage ? `${row.leverage.type} ${row.leverage.value}x` : dash}</Fact>
            <Fact label="Margin (est.)">{row.leverage && row.valueUsd !== null ? formatUsd(row.valueUsd / row.leverage.value) : dash}</Fact>
            <Fact label="Liquidation price">{row.liqPx === null ? dash : formatPrice(row.liqPx)}</Fact>
            <Fact label="Liq. distance" testId="pf-d-liq">
              {row.liqDistancePct === null ? dash : pct(row.liqDistancePct)}
              {isLiqAlert(row.liqDistancePct) && (
                <span className="mt-1 flex items-center gap-1 text-xs text-status-breached">
                  <AlertTriangle className="size-3" aria-hidden="true" /> Near liquidation
                </span>
              )}
              {isLiqDistanceAbsurd(row.liqDistancePct) && (
                <span className="block text-xs text-muted-foreground">Likely an account-wide price (portfolio margin), not this position's.</span>
              )}
            </Fact>
            <Fact label="Funding" testId="pf-d-funding">
              {row.fundingHourlyPct === null ? dash : `${pct(row.fundingHourlyPct, 4)}/h`} · {row.fundingAnnualPct === null ? dash : `${pct(row.fundingAnnualPct)} APR`}
              {direction(row.carryPerDayUsd) && <span className="block text-xs text-muted-foreground">{direction(row.carryPerDayUsd)}</span>}
            </Fact>
            <Fact label="Carry per day">
              <span className={toneOf(row.carryPerDayUsd)}>{signedMoney(row.carryPerDayUsd)}</span>
            </Fact>
            <Fact label="Funding since open">
              <span className={toneOf(row.fundingSinceOpenUsd)}>{signedMoney(row.fundingSinceOpenUsd)}</span>
            </Fact>
          </>
        ) : (
          row.kind === "spot" && <Fact label="Price">Valued at mark {row.markPx === null ? dash : formatPrice(row.markPx)}</Fact>
        )}
        {(perp || row.kind === "spot") && (
          <>
            <Fact label="Hedge coverage" testId="pf-d-coverage">
              {coverage?.coveragePct == null ? dash : unsignedPct(coverage.coveragePct, 1)}
              {coverage && <span className="block text-xs text-muted-foreground">Net delta {signedUsd(coverage.netDeltaUsd)}</span>}
            </Fact>
            {row.driftPct !== null && <Fact label="Drift">{pct(row.driftPct)}</Fact>}
            <Fact label={`Funding − fees (${range})`}>
              {net === null ? <Unavailable what="Funding minus fees" tip="No funding and fee history for this range." /> : <span className={toneOf(net)}>{signedUsd(net)}</span>}
            </Fact>
          </>
        )}
      </dl>
      {row.kind !== "cash" && (
        <Button asChild size="sm">
          <Link to={`/app?ask=${encodeURIComponent(askText(row))}`} data-testid="pf-hedge-cta">
            Hedge / Manage
          </Link>
        </Button>
      )}
    </div>
  )
}

type Props = { row: PortfolioRow; coverage: Coverage | undefined; history: History | null; range: Range }

export function InlineDetail(props: Props) {
  return (
    <div className="border-t border-raised bg-background/40 px-4 py-4" data-testid={`pf-detail-${props.row.id}`}>
      <Body {...props} />
    </div>
  )
}

const FOCUSABLE = "a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])"

// A bottom sheet for narrow screens: focus moves in, Tab stays inside, Escape closes.
export function DetailSheet({ onClose, ...props }: Props & { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), [])
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") return onClose()
    if (e.key !== "Tab") return
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
    const [first, last] = [items[0], items[items.length - 1]]
    if (e.shiftKey && document.activeElement === first) last.focus()
    else if (!e.shiftKey && document.activeElement === last) first.focus()
    else return
    e.preventDefault()
  }
  return (
    <div className="fixed inset-0 z-50">
      <button type="button" tabIndex={-1} aria-label="Close details" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={`${props.row.coin} position details`}
        onKeyDown={onKeyDown}
        className="absolute inset-x-0 bottom-0 max-h-[85vh] space-y-4 overflow-y-auto rounded-t-2xl border border-raised bg-panel p-4"
        data-testid={`pf-detail-${props.row.id}`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{props.row.coin} position</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="Close" data-autofocus onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <Body {...props} />
      </div>
    </div>
  )
}
