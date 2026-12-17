import { StatusChip } from "@/StatusChip"
import { LoaderCircle, TriangleAlert } from "lucide-react"
import { compactMoney, dash, heroSignedUsd, heroUsd, pct, signedMoney, unsignedPct } from "@/lib/format"
import { DRIFT_ALERT_PCT } from "@/lib/hedge"
import type { Summary } from "@/lib/portfolioRows"
import { useTween } from "@/lib/useTween"

const per = (a: number | null, b: number | null) => (a === null || b === null || a + b === 0 ? null : (a / (a + b)) * 100)

// A hero number: a 300ms count tween between values, a dash while it is missing.
function Count({ value, fmt }: { value: number | null; fmt: (v: number) => string }) {
  const shown = useTween(value)
  return <>{shown === null ? dash : fmt(shown)}</>
}

const MARGIN_BAR = { healthy: "bg-status-healthy", drifting: "bg-status-drifting", breached: "bg-status-breached" } as const

// The delta meter: a tick at zero and a marker. Risk colour appears only past the drift threshold.
function DeltaMeter({ pct: p }: { pct: number }) {
  const drifting = Math.abs(p) > DRIFT_ALERT_PCT
  const at = 50 + Math.max(-1, Math.min(1, p / 20)) * 50
  return (
    <div className="relative h-1.5 rounded-full bg-raised" role="img" aria-label={`Net delta ${pct(p, 1)} of gross exposure`}>
      <span
        className={`absolute inset-y-0 rounded-full ${drifting ? "bg-status-drifting" : p >= 0 ? "bg-long" : "bg-short"}`}
        style={{ left: `${Math.min(50, at)}%`, width: `${Math.abs(at - 50)}%` }}
      />
      <span className="absolute inset-y-[-2px] left-1/2 w-px bg-muted-foreground/60" />
    </div>
  )
}

function Mini({ label, testId, children }: { label: string; testId: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-meta" data-testid={testId}>
      <dt className="whitespace-nowrap text-muted-foreground">{label}</dt>
      <dd className="num whitespace-nowrap text-foreground">{children}</dd>
    </div>
  )
}

// Net worth, net delta and margin are the anchors; the rest is one quiet row. Every figure is a dash while a ticked wallet is missing.
export type Partial = { loaded: number; counted: number; waiting: string[]; loading: boolean }

// Some ticked wallets have not answered. Neutral, not an error: it fades in after 400ms so a fast load never flashes it.
function PartialChip({ p }: { p: Partial }) {
  return (
    <span
      className="ml-2 inline-flex animate-chip-in items-center gap-1.5 rounded-full bg-[#18253A] px-2 py-0.5 text-xs text-[#8B99AE]"
      title={`Waiting on ${p.waiting.join(", ")}`}
      data-testid="partial-chip"
    >
      {p.loading && <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
      Partial · {p.loaded} of {p.counted} wallets
    </span>
  )
}

export function PortfolioHero({ summary: s, pending, updatedAt, partial }: { summary: Summary; pending: boolean; updatedAt: number | null; partial: Partial | null }) {
  if (pending)
    return (
      <div className="card h-48 animate-pulse motion-reduce:animate-none" data-testid="pf-summary-loading" aria-busy="true" />
    )
  const spotShare = per(s.spotNotionalUsd, s.perpNotionalUsd)
  const bias = s.netDeltaPct === null ? null : Math.abs(s.netDeltaPct) < 1 ? "neutral" : s.netDeltaPct > 0 ? "net long" : "net short"
  const drifting = s.netDeltaPct !== null && Math.abs(s.netDeltaPct) > DRIFT_ALERT_PCT
  const time = updatedAt === null ? null : new Date(updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  return (
    <section className="card @container space-y-4 p-4 md:p-6" aria-label="Portfolio summary" data-testid="portfolio-hero">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 @3xl:grid-cols-12" data-testid="pf-summary">
        <div className="col-span-2 min-w-0 space-y-1 @3xl:col-span-5" data-testid="pf-net-worth">
          <dt className="caps-label">Net worth</dt>
          <dd>
            <p className="num text-[32px] leading-9 font-semibold whitespace-nowrap @3xl:text-display-xl">
              <Count value={s.netWorthUsd} fmt={heroUsd} />
            </p>
            <p className="text-meta text-muted-foreground">
              {s.unpricedCount > 0 ? `${s.unpricedCount} unpriced ${s.unpricedCount === 1 ? "balance" : "balances"} not valued` : "Perp equity + spot + predictions"}
              {time !== null && ` · Updated ${time}`}
              {partial && <PartialChip p={partial} />}
            </p>
          </dd>
        </div>
        <div className="col-span-1 min-w-0 space-y-1 @3xl:col-span-4" data-testid="pf-net-delta">
          <dt className="caps-label">Net delta</dt>
          <dd className="space-y-2">
            <p className="num text-[24px] leading-8 font-semibold whitespace-nowrap @md:text-display-l">
              <Count value={s.netDeltaUsd} fmt={heroSignedUsd} />
            </p>
            {s.netDeltaPct !== null && <DeltaMeter pct={s.netDeltaPct} />}
            <p className="flex flex-wrap items-center gap-x-2 text-meta text-muted-foreground">
              {s.netDeltaPct === null ? "Not available" : `${unsignedPct(Math.abs(s.netDeltaPct), 1)} of gross exposure · ${bias}`}
              {drifting && (
                <span className="inline-flex items-center gap-1 text-status-drifting">
                  <TriangleAlert className="size-3" aria-hidden="true" /> Drifting
                </span>
              )}
            </p>
          </dd>
        </div>
        <div className="col-span-1 min-w-0 space-y-1 @3xl:col-span-3" data-testid="pf-margin">
          <dt className="caps-label whitespace-nowrap">Margin used</dt>
          <dd className="space-y-2">
            <p className="num text-[24px] leading-8 font-semibold whitespace-nowrap @md:text-display-l">{s.marginUsedPct === null ? dash : unsignedPct(s.marginUsedPct, 1)}</p>
            {s.marginUsedPct !== null && s.marginTone !== null && (
              <div className="h-1.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`Margin used ${s.marginUsedPct.toFixed(1)}%`}>
                <span className={`block h-full ${MARGIN_BAR[s.marginTone]}`} style={{ width: `${Math.min(100, s.marginUsedPct)}%` }} />
              </div>
            )}
            <p className="text-meta text-muted-foreground">
              {s.portfolioMargin
                ? "Portfolio margin ratio"
                : `${compactMoney(s.marginUsedUsd)} of ${compactMoney(s.accountValueUsd)} · ${compactMoney(s.withdrawableUsd)} withdrawable`}
            </p>
            {s.marginTone !== null && <StatusChip status={s.marginTone} />}
          </dd>
        </div>
      </dl>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 border-t border-hairline pt-3" data-testid="pf-secondary">
        <Mini label="Spot / Perp" testId="pf-spot-perp">
          {spotShare === null ? (
            dash
          ) : (
            <span className="inline-flex items-center gap-2">
              {Math.round(spotShare)}% / {Math.round(100 - spotShare)}%
              <span className="flex h-1.5 w-20 overflow-hidden rounded-full" role="img" aria-label={`Spot ${spotShare.toFixed(0)}%, perp ${(100 - spotShare).toFixed(0)}%`}>
                <span className="h-full bg-long" style={{ width: `${spotShare}%` }} />
                <span className="h-full bg-short" style={{ width: `${100 - spotShare}%` }} />
              </span>
            </span>
          )}
        </Mini>
        <Mini label="Unrealized PnL" testId="pf-upnl">
          {signedMoney(s.unrealizedPnlUsd)}
        </Mini>
        <Mini label="Funding run-rate" testId="pf-carry">
          {signedMoney(s.carryPerDayUsd)}
          {s.carryPerDayUsd !== null && "/day"} <span className="text-muted-foreground">· {s.carryAprPct === null ? dash : `${pct(s.carryAprPct)} APR`}</span>
        </Mini>
      </dl>
    </section>
  )
}
