import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Link } from "react-router"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Unavailable } from "@/Unavailable"
import { dash, money, pct, signedMoney, signedUsd, size, unsignedPct } from "@/lib/format"
import { formatPrice, formatUsd, isLiqAlert, isLiqDistanceAbsurd } from "@/lib/hedge"
import { netPnl, strategyComponents, type History, type Range } from "@/lib/history"
import type { Coverage, PortfolioRow } from "@/lib/portfolioRows"

// The CTA only fills the chat box: the text is for the user to read and send.
const askText = (r: PortfolioRow) =>
  r.kind === "spot" ? `Hedge my ${r.coin} spot with a ${r.coin} perp short.` : `Check my ${r.coin} hedge: drift, funding and liquidation distance.`

function Fact({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta text-muted-foreground">{label}</dt>
      <dd className="num text-num break-words whitespace-normal" data-testid={testId}>
        {children}
      </dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-3" aria-label={title}>
      <h3 className="caps-label">{title}</h3>
      <dl className="space-y-3">{children}</dl>
    </section>
  )
}

const direction = (carry: number | null) => (carry === null || carry === 0 ? null : carry > 0 ? "you receive" : "you pay")

// The facts in three groups: Position, Risk, Income. Money is neutral; sign carries the meaning.
function Body({ row, coverage, history, range }: { row: PortfolioRow; coverage: Coverage | undefined; history: History | null; range: Range }) {
  const perp = row.kind === "long" || row.kind === "short"
  const change = row.entryPx && row.markPx !== null ? ((row.markPx - row.entryPx) / row.entryPx) * 100 : null
  const net = history === null || row.kind === "cash" ? null : netPnl(strategyComponents(history, range, row.coin))
  const hedgeable = perp || row.kind === "spot"
  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-3">
        <Section title="Position">
          <Fact label="Size">
            {size(row.size)} {row.coin}
          </Fact>
          <Fact label="Notional">{money(row.valueUsd)}</Fact>
          {perp ? (
            <>
              <Fact label="Entry → mark" testId="pf-d-entry">
                {row.entryPx === null ? dash : formatPrice(row.entryPx)} → {row.markPx === null ? dash : formatPrice(row.markPx)}
                {change !== null && <span className="block text-meta text-muted-foreground">{pct(change)} since entry</span>}
              </Fact>
              <Fact label="Leverage">{row.leverage ? `${row.leverage.type} ${row.leverage.value}x` : dash}</Fact>
            </>
          ) : (
            row.kind === "spot" && <Fact label="Price">Valued at mark {row.markPx === null ? dash : formatPrice(row.markPx)}</Fact>
          )}
        </Section>
        <Section title="Risk">
          {perp && (
            <>
              <Fact label="Margin (est.)">{row.leverage && row.valueUsd !== null ? formatUsd(row.valueUsd / row.leverage.value) : dash}</Fact>
              <Fact label="Liquidation price">{row.liqPx === null ? dash : formatPrice(row.liqPx)}</Fact>
              <Fact label="Liq. distance" testId="pf-d-liq">
                {row.liqDistancePct === null ? dash : pct(row.liqDistancePct)}
                {isLiqAlert(row.liqDistancePct) && <span className="block text-meta text-muted-foreground">Near liquidation</span>}
                {isLiqDistanceAbsurd(row.liqDistancePct) && (
                  <span className="block text-meta text-muted-foreground">Likely an account-wide price (portfolio margin), not this position's.</span>
                )}
              </Fact>
            </>
          )}
          {hedgeable && (
            <>
              <Fact label="Hedge coverage" testId="pf-d-coverage">
                {coverage?.coveragePct == null ? dash : unsignedPct(coverage.coveragePct, 1)}
                {coverage && <span className="block text-meta text-muted-foreground">Net delta {signedUsd(coverage.netDeltaUsd)}</span>}
              </Fact>
              {row.driftPct !== null && <Fact label="Drift">{pct(row.driftPct)}</Fact>}
            </>
          )}
        </Section>
        <Section title="Income">
          {perp && (
            <>
              <Fact label="Funding" testId="pf-d-funding">
                {row.fundingHourlyPct === null ? dash : `${pct(row.fundingHourlyPct, 4)}/h`} · {row.fundingAnnualPct === null ? dash : `${pct(row.fundingAnnualPct)} APR`}
                {direction(row.carryPerDayUsd) && <span className="block text-meta text-muted-foreground">{direction(row.carryPerDayUsd)}</span>}
              </Fact>
              <Fact label="Carry per day" testId="pf-d-carry">
                {signedMoney(row.carryPerDayUsd)}
              </Fact>
              <Fact label="Funding since open" testId="pf-d-since-open">
                {signedMoney(row.fundingSinceOpenUsd)}
              </Fact>
            </>
          )}
          {hedgeable && (
            <Fact label={`Funding − fees (${range})`} testId="pf-d-net">
              {net === null ? <Unavailable what="Funding minus fees" tip="No funding and fee history for this range." /> : signedUsd(net)}
            </Fact>
          )}
        </Section>
      </div>
      {row.kind !== "cash" && (
        <div className="flex flex-wrap gap-2">
          <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
            <Link to={`/app?ask=${encodeURIComponent(askText(row))}`} data-testid="pf-hedge-cta">
              Draft hedge
            </Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link to={`/app?ask=${encodeURIComponent(`Check my ${row.coin} hedge: drift, funding and liquidation distance.`)}`} data-testid="pf-manage-cta">
              Manage
            </Link>
          </Button>
        </div>
      )}
    </div>
  )
}

// `extra` is group-level controls (the order size) shown under the facts.
type Props = { row: PortfolioRow; coverage: Coverage | undefined; history: History | null; range: Range; extra?: ReactNode }

export function InlineDetail({ extra, ...props }: Props) {
  return (
    <div className="space-y-5 border-t border-hairline bg-background/40 p-4 md:p-6" data-testid={`pf-detail-${props.row.id}`}>
      <Body {...props} />
      {extra}
    </div>
  )
}

const FOCUSABLE = "a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])"

// A bottom sheet for narrow screens: focus moves in, Tab stays inside, Escape closes.
export function DetailSheet({ onClose, extra, ...props }: Props & { onClose: () => void }) {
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
  return createPortal(
    <div className="dark fixed inset-0 z-50 font-brand text-foreground">
      <button type="button" tabIndex={-1} aria-label="Close details" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={`${props.row.coin} position details`}
        onKeyDown={onKeyDown}
        className="card absolute inset-x-0 bottom-0 max-h-[85vh] space-y-4 overflow-y-auto rounded-b-none bg-raised p-4"
        data-testid="position-detail-sheet"
      >
        <span className="mx-auto -mt-1 block h-1 w-10 rounded-full bg-muted-foreground/40" aria-hidden="true" data-testid="sheet-handle" />
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-title font-semibold">{props.row.coin} position</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="Close" data-autofocus onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <Body {...props} />
        {extra}
      </div>
    </div>,
    document.body,
  )
}
