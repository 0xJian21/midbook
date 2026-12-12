import { useEffect, useRef } from "react"
import { Link } from "react-router"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { dash, pct, signed, signedUsd, size, unsignedPct } from "@/lib/format"
import { formatPrice, formatUsd } from "@/lib/hedge"
import { clampCoverage, COVERAGE_MAX, COVERAGE_PRESETS, type HedgePreview } from "@/lib/hedgePreview"
import type { Item } from "@/lib/portfolioModel"

const whole = (x: number) => formatUsd(x).replace(/\.\d\d$/, "")
const signedPrice = (x: number) => `${x < 0 ? "-" : "+"}${formatPrice(Math.abs(x))}`

type Props = {
  spot: Item
  perp: Item
  preview: HedgePreview
  warnings: string[]
  coveragePct: number
  demo: boolean
  onCoverage: (pct: number) => void
  onUnlink: () => void
  onClose: () => void
}

// What a spot + perp pair would do, and a way to put the ask into the chat composer. Read-only: "Stage Hedge Draft"
// only navigates to /app?ask=; the user sends the message and approves through the usual card flow.
export function HedgePreviewPanel({ spot, perp, preview: p, warnings, coveragePct, demo, onCoverage, onUnlink, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  const addUsd = p.addShortCoins * p.perpMarkPx
  const ask = p.crossAsset
    ? `Hedge my ${spot.coin} spot with a ${perp.coin} perp short, about ${whole(addUsd)} (proxy hedge).`
    : `Hedge ${coveragePct}% of my ${spot.coin} spot with a ${perp.coin} perp short, about ${whole(addUsd)}.`
  const canStage = !p.addsExposure && addUsd > 0
  const basisTip = p.crossAsset ? "Basis needs spot and perp of the same asset." : "Spot price unavailable; basis needs the spot mid."

  return (
    <section
      role="dialog"
      aria-labelledby="hp-title"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="fixed inset-x-0 bottom-0 z-40 max-h-[75vh] space-y-3 overflow-y-auto rounded-t-2xl border border-border bg-card p-4 shadow-2xl lg:static lg:max-h-none lg:rounded-xl lg:bg-background/40 lg:shadow-none"
      data-testid="hedge-preview"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h4 id="hp-title" ref={heading} tabIndex={-1} className="text-sm font-medium outline-none">
            Hedge preview: {spot.coin} spot ↔ {perp.coin} perp {perp.side}
          </h4>
          {demo && <p className="text-[10px] text-muted-foreground">Demo data</p>}
        </div>
        <button type="button" aria-label="Close preview" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-raised hover:text-foreground" data-testid="hp-close">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-1.5 text-xs">
        <p data-testid="hp-prices">
          Spot {p.spotPx === null ? dash : formatPrice(p.spotPx)} ({p.spotPxSource === "spot-mid" ? (demo ? "demo mid" : "spot mid") : "position mark"}) · Perp mark {formatPrice(p.perpMarkPx)}
        </p>
        <p data-testid="hp-basis" title={p.basisUsd === null ? basisTip : undefined}>
          Basis {p.basisUsd === null ? dash : `${signedPrice(p.basisUsd)} (${signed(p.basisBps!)}${p.basisBps!.toFixed(1)} bps, ${pct(p.basisPct!)})`}
        </p>
        <p data-testid="hp-funding">
          Funding {pct(p.fundingHourlyPct, 4)}/h · {pct(p.fundingAprPct)} APR{p.fundingHourlyPct === 0 ? "" : p.hedgeSideReceives ? " · you receive" : " · you pay"}
        </p>
        <p data-testid="hp-delta">
          Spot delta {formatUsd(p.spotDeltaUsd)} · Proposed short {formatUsd(p.targetShortUsd)} · Net delta after {formatUsd(p.resultingNetDeltaUsd)}
        </p>
      </div>

      <div className="space-y-2 border-t border-border pt-2" data-testid="hp-coverage">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Coverage target">
          {COVERAGE_PRESETS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={coveragePct === v}
              onClick={() => onCoverage(v)}
              className="min-h-8 rounded-full border border-border px-3 text-xs outline-none hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-accent/60 aria-pressed:bg-accent/10"
              data-testid={`hp-preset-${v}`}
            >
              {v}%
            </button>
          ))}
          <input
            type="number"
            min={0}
            max={COVERAGE_MAX}
            value={coveragePct}
            aria-label="Coverage percent"
            onChange={(e) => onCoverage(clampCoverage(Number(e.target.value)))}
            className="h-8 w-16 rounded-md border border-input bg-background px-2 text-xs"
            data-testid="hp-coverage-input"
          />
        </div>
        <input type="range" min={0} max={COVERAGE_MAX} step={1} value={coveragePct} aria-label="Coverage target" onChange={(e) => onCoverage(Number(e.target.value))} className="w-full accent-accent" data-testid="hp-slider" />
        <p className="text-xs text-muted-foreground" role="status">
          Coverage now {p.coverageNowPct === null ? dash : unsignedPct(p.coverageNowPct, 0)} → after {p.coverageAfterPct === null ? dash : unsignedPct(p.coverageAfterPct, 0)}
        </p>
      </div>

      <div className="space-y-1.5 text-xs">
        <p className="font-medium" data-testid="hp-size">
          Add short {size(p.addShortCoins)} {perp.coin} ≈ {formatUsd(addUsd)}
        </p>
        <p data-testid="hp-carry">
          Est. carry {signedUsd(p.carryPerDayUsd)}/day · {signedUsd(p.carryPerYearUsd)}/year at current rates
        </p>
      </div>

      {warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-status-drifting/10 p-2 text-xs text-status-drifting" data-testid="hp-warnings">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
        {canStage ? (
          <Button asChild size="sm">
            <Link to={`/app?ask=${encodeURIComponent(ask)}`} data-testid="hp-stage">
              Stage Hedge Draft
            </Link>
          </Button>
        ) : (
          <Button size="sm" disabled data-testid="hp-stage">
            Stage Hedge Draft
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={onUnlink} data-testid="hp-unlink">
          Remove pair
        </Button>
        <p className="w-full text-[10px] text-muted-foreground">
          {canStage || p.addsExposure ? "Fills the chat box. Nothing is sent or traded until you send it and approve." : "Already at or above this coverage. Raise it to add a short."}
        </p>
      </div>
    </section>
  )
}
