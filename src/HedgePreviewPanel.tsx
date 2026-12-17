import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Link } from "react-router"
import { Check, TriangleAlert, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { dash, pct, signed, signedUsd, size, unsignedPct } from "@/lib/format"
import { formatPrice, formatUsd } from "@/lib/hedge"
import { CG_CHECK_BPS, cgCheck, clampCoverage, COVERAGE_MAX, COVERAGE_PRESETS, type HedgePreview } from "@/lib/hedgePreview"
import { CG_COINS, useCgRef } from "@/lib/marketReference"
import type { Item } from "@/lib/portfolioModel"
import { useTween } from "@/lib/useTween"

const whole = (x: number) => formatUsd(x).replace(/\.\d\d$/, "")
const signedWhole = (x: number) => `${x < 0 ? "-" : x > 0 ? "+" : ""}${whole(Math.abs(x))}`
const signedPrice = (x: number) => `${x < 0 ? "-" : "+"}${formatPrice(Math.abs(x))}`
const SEGMENTS = [...COVERAGE_PRESETS, "custom"] as const

// Icon + word + fill, never colour alone.
function StatusChip({ drifting, label }: { drifting: boolean; label?: string }) {
  const Icon = drifting ? TriangleAlert : Check
  return (
    <span className={`inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-meta font-medium whitespace-nowrap ${drifting ? "bg-status-drifting-bg text-status-drifting" : "bg-status-healthy-bg text-status-healthy"}`}>
      <Icon aria-hidden="true" className="size-3" />
      {label ?? (drifting ? "Drifting" : "Healthy")}
    </span>
  )
}

function Stat({ label, value, meta, testId, tip }: { label: string; value: string; meta?: string; testId: string; tip?: string }) {
  return (
    <div title={tip} data-testid={testId}>
      <div className="label-caps">{label}</div>
      <div className="font-figure text-num whitespace-nowrap tabular-nums">{value}</div>
      {meta && <div className="text-meta text-muted-foreground">{meta}</div>}
    </div>
  )
}

type Props = {
  spot: Item
  perp: Item
  preview: HedgePreview
  warnings: string[]
  coveragePct: number
  threshold: number
  demo: boolean
  onCoverage: (pct: number) => void
  onUnlink: () => void
  onClose: () => void
}

// The ticket for a spot + perp pair: a drawer over the canvas on desktop, a bottom sheet with two snaps (45% and 90%)
// on a phone. Read-only: "Draft hedge" only navigates to /app?ask=; the user sends the message and approves through
// the usual card flow.
export function HedgePreviewPanel({ spot, perp, preview: p, warnings, coveragePct, threshold, demo, onCoverage, onUnlink, onClose }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const [snap, setSnap] = useState<"half" | "full">("half")
  const [customOpen, setCustomOpen] = useState(false)
  const grab = useRef<{ y: number; moved: boolean } | null>(null)

  const addUsd = p.addShortCoins * p.perpMarkPx
  const ask = p.crossAsset
    ? `Hedge my ${spot.coin} spot with a ${perp.coin} perp short, about ${whole(addUsd)} (proxy hedge).`
    : `Hedge ${coveragePct}% of my ${spot.coin} spot with a ${perp.coin} perp short, about ${whole(addUsd)}.`
  const canStage = !p.addsExposure && p.addShortCoins > 0
  const atTarget = !p.addsExposure && p.addShortCoins <= 0
  const fullyHedged = atTarget && (p.coverageNowPct ?? 0) >= 99.5
  const basisTip = p.crossAsset ? "Basis needs spot and perp of the same asset." : "Spot price unavailable; basis needs the spot mid."
  const driftingNow = p.driftNowPct !== null && p.driftNowPct > threshold
  const driftingAfter = p.driftAfterPct !== null && p.driftAfterPct > threshold
  const cg = useCgRef(perp.coin, demo)
  const showCg = !p.crossAsset && CG_COINS.includes(perp.coin)
  const check = cg.status === "ok" ? cgCheck(p, cg.price) : null
  const bps = (x: number | null) => (x === null ? dash : `${signed(x)}${x.toFixed(1)} bps`)
  const netAfter = useTween(p.resultingNetDeltaUsd)
  const active = !customOpen && (COVERAGE_PRESETS as number[]).includes(coveragePct) ? coveragePct : "custom"
  const frac = (v: number) => `calc(8px + (100% - 16px) * ${v / COVERAGE_MAX})`

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={onClose} aria-hidden="true" />
      <section
        role="dialog"
        aria-labelledby="hp-title"
        data-snap={snap}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="group/sheet surface-drawer fixed inset-x-0 bottom-0 z-40 flex h-[45svh] flex-col overflow-hidden rounded-t-2xl transition-[height] duration-240 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none data-[snap=full]:h-[90svh] max-md:animate-sheet-in md:absolute md:inset-x-auto md:top-3 md:right-3 md:bottom-3 md:h-auto! md:w-[400px] md:rounded-xl md:animate-drawer-in"
        data-testid="hedge-preview"
      >
        <button
          type="button"
          aria-label={snap === "half" ? "Expand preview" : "Collapse preview"}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            grab.current = { y: e.clientY, moved: false }
          }}
          onPointerUp={(e) => {
            const dy = e.clientY - (grab.current?.y ?? e.clientY)
            if (Math.abs(dy) < 24) return
            grab.current!.moved = true
            if (dy < 0) setSnap("full")
            else if (snap === "full") setSnap("half")
            else onClose()
          }}
          onClick={() => {
            if (grab.current?.moved) grab.current = null
            else setSnap(snap === "half" ? "full" : "half")
          }}
          className="grid h-6 w-full shrink-0 touch-none place-items-center outline-none focus-visible:ring-2 focus-visible:ring-accent md:hidden"
          data-testid="hp-handle"
        >
          <span className="h-1 w-10 rounded-full bg-raised" />
        </button>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 pt-1 pb-3 md:pt-4">
          <header>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h4 id="hp-title" ref={heading} tabIndex={-1} className="text-title outline-none">
                  {spot.coin} spot ↔ {perp.coin} perp {perp.side}
                </h4>
                <p className="mt-0.5 flex items-center gap-2 text-meta text-muted-foreground">
                  Hyperliquid{demo ? " · Demo" : ""}
                  {p.driftNowPct !== null && <StatusChip drifting={driftingNow} />}
                </p>
              </div>
              <button type="button" aria-label="Close preview" onClick={onClose} className="grid size-8 place-items-center rounded-md text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent" data-testid="hp-close">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="hidden grid-cols-2 gap-x-4 gap-y-3 border-t border-hairline pt-3 group-data-[snap=full]/sheet:grid md:grid" data-testid="hp-market">
            <Stat testId="hp-spot-mid" label="Spot mid" value={p.spotPx === null ? dash : formatPrice(p.spotPx)} meta={p.spotPxSource === "spot-mid" ? (demo ? "demo mid" : "spot mid") : "position mark"} />
            <Stat testId="hp-perp-mark" label="Perp mark" value={formatPrice(p.perpMarkPx)} />
            {p.basisMismatch ? (
              <Stat testId="hp-basis" label="Basis" value="Price mismatch" meta="Spot and perp prices disagree; can't compute basis" />
            ) : (
              <Stat testId="hp-basis" label="Basis" tip={p.basisUsd === null ? basisTip : undefined} value={p.basisUsd === null ? dash : `${signedPrice(p.basisUsd)} · ${signed(p.basisBps!)}${p.basisBps!.toFixed(1)} bps`} />
            )}
            <Stat
              testId="hp-funding"
              label="Funding"
              value={`${pct(p.fundingAprPct)} APR`}
              meta={`${pct(p.fundingHourlyPct, 4)}/h${p.fundingHourlyPct === 0 ? "" : p.hedgeSideReceives ? " · you receive" : " · you pay"}`}
            />
          </div>

          {showCg && (
            <div className="hidden space-y-1 border-t border-hairline pt-3 group-data-[snap=full]/sheet:block md:block">
              <p className="text-meta leading-5 text-muted-foreground" data-testid="hp-cg-ref">
                {cg.status === "loading" ? "CoinGecko ref …" : check === null || cg.status !== "ok" ? "CoinGecko unavailable" : (
                  <>
                    <span data-cg-seg className="whitespace-nowrap">CoinGecko ref {formatPrice(cg.price)}{cg.stale ? " (stale)" : ""}</span>
                    {" · "}
                    <span data-cg-seg className="whitespace-nowrap">spot vs CG {bps(check.spotBps)}</span>
                    {" · "}
                    <span data-cg-seg className="whitespace-nowrap">perp vs CG {bps(check.perpBps)}</span>
                    {check.checkPrice && (
                      <strong data-cg-seg className="ml-2 inline-flex items-center gap-1 whitespace-nowrap text-status-drifting">
                        <TriangleAlert aria-hidden="true" className="size-3" />
                        Check price (over {CG_CHECK_BPS} bps)
                      </strong>
                    )}
                  </>
                )}
              </p>
              <a href="https://www.coingecko.com" target="_blank" rel="noreferrer" className="text-meta text-muted-foreground underline underline-offset-2 hover:text-foreground">
                Data provided by CoinGecko
              </a>
            </div>
          )}

          <div className="hidden space-y-3 border-t border-hairline pt-3 group-data-[snap=full]/sheet:block md:block" data-testid="hp-coverage">
            <div className="flex items-baseline justify-between">
              <span className="label-caps">Hedge coverage</span>
              <span className="font-figure text-num tabular-nums" role="status">
                {p.coverageNowPct === null ? dash : unsignedPct(p.coverageNowPct, 0)} → <strong>{p.coverageAfterPct === null ? dash : unsignedPct(p.coverageAfterPct, 0)}</strong>
              </span>
            </div>
            <div className="relative grid grid-cols-4 rounded-lg bg-background p-0.5" role="group" aria-label="Coverage target">
              <span
                aria-hidden="true"
                className="absolute inset-y-0.5 left-0.5 w-[calc(25%-2px)] rounded-md bg-raised transition-transform duration-200 ease-[cubic-bezier(.34,1.3,.64,1)] motion-reduce:transition-none"
                style={{ transform: `translateX(${SEGMENTS.indexOf(active)  * 100}%)` }}
              />
              {SEGMENTS.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={active === v}
                  onClick={() => {
                    setCustomOpen(v === "custom")
                    if (v !== "custom") onCoverage(v)
                  }}
                  className="relative z-10 h-8 rounded-md text-meta font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-accent aria-pressed:text-foreground"
                  data-testid={`hp-preset-${v}`}
                >
                  {v === "custom" ? "Custom" : v}
                </button>
              ))}
            </div>
            {active === "custom" && (
              <label className="flex items-center gap-2 text-meta text-muted-foreground">
                Custom
                <span className="relative">
                  <input
                    type="number"
                    min={0}
                    max={COVERAGE_MAX}
                    value={coveragePct}
                    aria-label="Coverage percent"
                    onChange={(e) => onCoverage(clampCoverage(Number(e.target.value)))}
                    className="h-8 w-20 rounded-md border border-input bg-background pr-6 pl-2 font-figure text-num text-foreground"
                    data-testid="hp-coverage-input"
                  />
                  <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">%</span>
                </span>
              </label>
            )}
            <div className="relative pt-1 pb-3.5">
              <input
                type="range"
                min={0}
                max={COVERAGE_MAX}
                step={5}
                value={coveragePct}
                aria-label="Coverage target"
                onChange={(e) => onCoverage(Number(e.target.value))}
                className="hp-range"
                style={{ "--fill": frac(coveragePct) } as CSSProperties}
                data-testid="hp-slider"
              />
              {p.coverageNowPct !== null && (
                <span aria-hidden="true" className="pointer-events-none absolute top-1 flex -translate-x-1/2 flex-col items-center" style={{ left: frac(Math.min(COVERAGE_MAX, p.coverageNowPct)) }}>
                  <span className="h-4 w-px bg-foreground/60" />
                  <span className="text-[11px] leading-[14px] text-muted-foreground">now</span>
                </span>
              )}
            </div>
          </div>

          {atTarget ? (
            <p className="flex items-center gap-2 rounded-lg bg-status-healthy-bg px-3 py-2 text-meta text-status-healthy" data-testid="hp-at-target">
              <Check className="size-4 shrink-0" aria-hidden="true" />
              {fullyHedged ? `Already fully hedged at ${unsignedPct(p.coverageNowPct!, 0)}.` : (p.coverageNowPct ?? 0) >= coveragePct ? `Already at ${unsignedPct(p.coverageNowPct!, 0)}, above this target.` : "The gap is smaller than one order step."}
            </p>
          ) : (
            <>
              <dl className="space-y-1.5 border-t border-hairline pt-3" data-testid="hp-delta">
                <div className="grid grid-cols-[5.5rem_1fr_auto_1fr] items-center gap-x-2">
                  <dt className="label-caps">Net delta</dt>
                  <dd className="font-figure text-num whitespace-nowrap tabular-nums text-right" data-testid="hp-delta-before">{signedWhole(p.netDeltaNowUsd)}</dd>
                  <span aria-hidden="true" className="text-muted-foreground">→</span>
                  <dd className="font-figure text-title whitespace-nowrap tabular-nums" data-testid="hp-delta-after">{signedWhole(Math.round(netAfter))}</dd>
                </div>
                <div className="grid grid-cols-[5.5rem_1fr_auto_1fr] items-center gap-x-2">
                  <dt className="label-caps">Coverage</dt>
                  <dd className="font-figure text-num whitespace-nowrap tabular-nums text-right">{p.coverageNowPct === null ? dash : unsignedPct(p.coverageNowPct, 0)}</dd>
                  <span aria-hidden="true" className="text-muted-foreground">→</span>
                  <dd className="font-figure text-title whitespace-nowrap tabular-nums">{p.coverageAfterPct === null ? dash : unsignedPct(p.coverageAfterPct, 0)}</dd>
                </div>
                <div className="grid grid-cols-[5.5rem_1fr_auto_1fr] items-center gap-x-2">
                  <dt className="label-caps">Drift</dt>
                  <dd className="flex justify-end">{p.driftNowPct === null ? dash : <StatusChip drifting={driftingNow} label={unsignedPct(p.driftNowPct, 0)} />}</dd>
                  <span aria-hidden="true" className="text-muted-foreground">→</span>
                  <dd>{p.driftAfterPct === null ? dash : <StatusChip drifting={driftingAfter} label={unsignedPct(p.driftAfterPct, 0)} />}</dd>
                </div>
              </dl>
              {canStage && (
                <div className="hidden space-y-1 border-t border-hairline pt-3 group-data-[snap=full]/sheet:block md:block">
                  <p className="font-figure text-num whitespace-nowrap tabular-nums" data-testid="hp-size">
                    Sell {size(p.addShortCoins)} {perp.coin} perp · ≈ {whole(addUsd)} notional
                  </p>
                  <p className="text-meta whitespace-nowrap text-muted-foreground" data-testid="hp-carry">
                    Est. carry {signedUsd(p.carryPerDayUsd)}/day · {signedWhole(Math.round(p.carryPerYearUsd))}/yr at current rates
                  </p>
                </div>
              )}
            </>
          )}

          {warnings.length > 0 && (
            <ul className="hidden space-y-1 rounded-lg bg-status-drifting-bg p-2 text-meta text-status-drifting group-data-[snap=full]/sheet:block md:block" data-testid="hp-warnings">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </div>

        <footer className="space-y-1.5 border-t border-hairline bg-panel px-4 py-3">
          {canStage ? (
            <Button asChild className="h-10 w-full bg-accent text-accent-foreground hover:bg-accent/90">
              <Link to={`/app?ask=${encodeURIComponent(ask)}`} data-testid="hp-stage">
                Draft hedge
              </Link>
            </Button>
          ) : (
            <Button disabled className="h-10 w-full" data-testid="hp-stage">
              {fullyHedged ? "Fully hedged" : p.addsExposure ? "Not a hedge" : "Nothing to add"}
            </Button>
          )}
          <Button type="button" variant="ghost" className="h-7 w-full text-muted-foreground" onClick={onUnlink} data-testid="hp-unlink">
            Remove pair
          </Button>
          <p className="text-meta text-muted-foreground">Goes to chat as a draft. Nothing trades until you approve it in the app or Telegram.</p>
        </footer>
      </section>
    </>
  )
}
