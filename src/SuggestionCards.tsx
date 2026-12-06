// Polymarket trends in chat (Track 4): the "Checked Polymarket trends" tool card, then preview-only suggestion
// cards and a compact list of related markets. There is deliberately no approve or execute control here:
// Polymarket is mainnet-only, and Midbook executes only on Hyperliquid testnet. Market text is untrusted data,
// rendered as plain text; links go only to polymarket.com market pages (checked when the reply was parsed).
import { useState } from "react"
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronDown, CircleAlert, Eye, Loader2 } from "lucide-react"
import type { ToolStep, TrendsMessage } from "@/lib/chatStore"
import { size } from "@/lib/format"
import { formatUsd } from "@/lib/hedge"
import { headlineOdds } from "@/lib/signals/polymarket"
import { probability, type PolymarketPreviewIntent, type Suggestion } from "@/lib/signals/suggest"
import { TRENDS_TITLE } from "@/lib/signals/trends"
import type { TrendingMarket } from "@/lib/signals/types"

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 })
const compactUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 })
const cents = (p: number) => `${Number((p * 100).toFixed(1))}¢`
const endsOn = (iso: string | null) =>
  iso ? `ends ${new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : "no end date"

export const PREVIEW_ONLY_TEXT =
  "Polymarket runs on mainnet only and has no testnet. Midbook only executes on Hyperliquid testnet, each order needing its own single-use approval, so a Polymarket leg is shown as a preview and never placed."

export function TrendsView({ m }: { m: TrendsMessage }) {
  const hedges = m.suggestions.filter((s): s is Suggestion & { intent: PolymarketPreviewIntent } => s.intent !== null)
  const related = m.suggestions.filter((s) => s.intent === null)
  return (
    <div className="space-y-4" data-testid="trends">
      <section className="overflow-hidden rounded-2xl border border-raised bg-panel/70" aria-label="Polymarket trends" data-testid="trends-tool-card">
        <h2 className="px-4 pt-3 pb-1.5 text-xs font-medium text-muted-foreground">Signals</h2>
        <ul>
          {m.status === "running" || !m.step ? (
            <li className="flex items-center gap-3 px-4 py-3 text-sm text-foreground">
              <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
              Checking Polymarket trends…
            </li>
          ) : (
            <StepRow step={m.step} />
          )}
        </ul>
      </section>
      {m.status === "error" && (
        <p className="border-l-2 border-status-breached pl-3 text-[15px] leading-7" role="alert" data-testid="trends-error">
          I couldn't read Polymarket trends: {m.error}. No markets are shown rather than made-up ones.
        </p>
      )}
      {m.status === "done" && m.note && (
        <p className="text-[15px] leading-7" data-testid="trends-note">
          {m.note}
        </p>
      )}
      {hedges.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground" data-testid="trends-intro">
            {hedges.length === 1 ? "One Polymarket leg" : `${hedges.length} Polymarket legs`} that would pay against your net exposure.{" "}
            {m.source === "demo" ? "Demo positions, live Polymarket prices." : "Live positions and prices."} Suggestions only.
          </p>
          {hedges.map((s) => (
            <SuggestionCard key={s.id} s={s} />
          ))}
        </div>
      )}
      {related.length > 0 && <RelatedList items={related} />}
    </div>
  )
}

const STEP_ICON = {
  ok: { Icon: CheckCircle2, cls: "text-status-healthy bg-status-healthy-bg", word: "OK" },
  warn: { Icon: AlertTriangle, cls: "text-status-drifting bg-status-drifting-bg", word: "Attention" },
  error: { Icon: CircleAlert, cls: "text-status-breached bg-status-breached-bg", word: "Alert" },
} as const

// Same shape as the check's tool cards: one line, the detail behind a toggle.
function StepRow({ step }: { step: ToolStep }) {
  const [open, setOpen] = useState(false)
  const { Icon, cls, word } = STEP_ICON[step.status]
  const panelId = `tool-${step.id}-detail`
  return (
    <li className="animate-in fade-in slide-in-from-bottom-1" data-testid={`tool-card-${step.id}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-raised/40 focus-visible:bg-raised/40"
      >
        <span className={`grid size-6 shrink-0 place-items-center rounded-full ${cls}`}>
          <Icon className="size-3.5" aria-label={word} />
        </span>
        <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2.5">
          <span className="block shrink-0 text-[15px] font-medium">{TRENDS_TITLE}</span>
          <span className="block text-sm text-muted-foreground sm:truncate" data-testid={`tool-result-${step.id}`}>
            {step.result}
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-subtle transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul id={panelId} className="space-y-1 px-4 pb-3.5 pl-13 text-sm text-muted-foreground" data-testid={`tool-detail-${step.id}`}>
          {step.detail.map((line, i) => (
            <li key={i} className="font-figure text-[12.5px] leading-5 break-words">
              {line}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

function MarketLink({ market, className = "" }: { market: TrendingMarket; className?: string }) {
  return (
    <a
      href={market.url}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex items-start gap-1 break-words text-foreground underline-offset-4 outline-none hover:text-accent hover:underline focus-visible:ring-2 focus-visible:ring-ring ${className}`}
      data-testid="suggestion-market-link"
    >
      <span className="min-w-0">{market.question}</span>
      <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-subtle group-hover:text-accent" aria-hidden="true" />
      <span className="sr-only">(opens polymarket.com in a new tab)</span>
    </a>
  )
}

function SuggestionCard({ s }: { s: Suggestion & { intent: PolymarketPreviewIntent } }) {
  const i = s.intent
  const name = i.outcome.toUpperCase()
  const paysIf = `${s.underlying} ends ${i.pays.direction} ${usd.format(i.pays.threshold)}`
  return (
    <article className="min-w-0 space-y-4 rounded-2xl border border-raised bg-panel/60 p-4" data-testid="suggestion-card" aria-label={`Hedge idea for ${s.underlying}`}>
      <header className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="grid h-7 shrink-0 place-items-center rounded-lg border border-white/5 bg-gradient-to-br from-[#1c2b44] to-[#131f33] px-1.5 font-figure text-[0.6rem] font-semibold tracking-tight text-[#c9d4e6]"
        >
          POLY
        </span>
        <h3 className="text-sm font-medium">Hedge idea · {s.underlying}</h3>
        <span className="ml-auto text-xs text-subtle">{s.exposure.side === "long" ? "Pays on a fall" : "Pays on a rally"}</span>
      </header>
      <p className="text-[15px] leading-7 break-words" data-testid="suggestion-text">
        {s.text}
      </p>
      <div className="space-y-1">
        <MarketLink market={s.market} className="text-[15px] font-medium" />
        <p className="text-xs text-subtle">
          polymarket.com · {endsOn(s.market.endDate)} · {compactUsd.format(s.market.volume24h)} 24h volume
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
        <Figure label="Price" value={`${name} ${cents(i.price)}`} sub={`${probability(i.price)} implied`} testid="suggestion-price" />
        <Figure label="Suggested stake" value={usd.format(i.stakeUsd)} sub={`${size(i.shares)} shares`} testid="suggestion-stake" />
        <Figure label="Pays if right" value={formatUsd(i.payoutUsd)} sub={`if ${paysIf}`} testid="suggestion-payout" />
      </dl>
      <div className="min-w-0 space-y-2 rounded-xl border border-dashed border-[#2a3a55] bg-background/40 p-3" data-testid="suggestion-intent">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Intent</span>
          <span
            className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-status-drifting/30 bg-status-drifting-bg px-2.5 py-0.5 text-xs font-medium text-status-drifting"
            data-testid="suggestion-preview-badge"
          >
            <Eye className="size-3.5" aria-hidden="true" />
            Suggestion · you place it
          </span>
        </div>
        <p className="font-figure text-[12.5px] leading-5 break-words text-foreground/90">
          Buy {name} on Polymarket · {size(i.shares)} shares at {cents(i.price)} · {usd.format(i.stakeUsd)}
        </p>
        <p className="font-figure text-[12.5px] leading-5 break-words text-muted-foreground">
          venue polymarket · mode {i.mode} · executable {String(i.executable)}
        </p>
      </div>
      <details className="group text-sm" data-testid="suggestion-why">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          Why preview only?
        </summary>
        <div className="mt-2 space-y-2 pl-5.5 leading-6 text-muted-foreground">
          <p>{PREVIEW_ONLY_TEXT}</p>
          <p className="break-words">{i.why}</p>
        </div>
      </details>
    </article>
  )
}

function Figure({ label, value, sub, testid }: { label: string; value: string; sub: string; testid: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-figure text-[15px] font-medium break-words" data-testid={testid}>
        {value}
      </dd>
      <dd className="text-xs break-words text-subtle">{sub}</dd>
    </div>
  )
}

function RelatedList({ items }: { items: Suggestion[] }) {
  return (
    <section className="min-w-0 space-y-2" aria-label="Related markets" data-testid="suggestion-related">
      <h3 className="text-xs font-medium text-muted-foreground">Related markets · no clear price direction, so no leg is suggested</h3>
      <ul className="divide-y divide-raised/70 overflow-hidden rounded-xl border border-raised bg-panel/40">
        {items.map((s) => {
          const odds = headlineOdds(s.market)
          return (
            <li key={s.id} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3.5 py-2.5 text-sm" data-testid="suggestion-related-item">
              <MarketLink market={s.market} className="min-w-0 flex-1" />
              <span className="shrink-0 font-figure text-xs text-muted-foreground">
                {odds.outcome} {probability(odds.price)} · {compactUsd.format(s.market.volume24h)}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
