import { lazy, Suspense, useMemo, useState, type ReactNode } from "react"
import { useNavigate } from "react-router"
import { Check, LayoutGrid, LoaderCircle, Network, Sparkles, X } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { Button } from "@/components/ui/button"
import { createSession, saveSession } from "@/lib/chatStore"
import { fixFromPortfolio } from "@/lib/chatRun"
import { describeDraft, draftHedgeFix, type Draft } from "@/lib/draft"
import { shortAddress } from "@/lib/format"
import { formatUsd } from "@/lib/hedge"
import type { Portfolio } from "@/lib/hyperliquid"
import { loadPermissions, policyFor } from "@/lib/permissions"
import {
  analysePortfolio,
  applyFilters,
  byPlatform,
  itemsOf,
  PLATFORM_LABEL,
  PLATFORM_SOURCE,
  PLATFORM_TYPES,
  totalUsd,
  type Analysis,
  type Item,
  type PlatformType,
} from "@/lib/portfolioModel"

const LinkMap = lazy(() => import("@/LinkMap"))

const money = (x: number | null) => (x === null ? "—" : formatUsd(x))

// Portfolio v2 (Track C): total value, filters by platform type and venue, positions grouped by platform, the link
// map, and "Analyse portfolio". list holds the ticked addresses that have loaded (or the demo portfolio).
export function PortfolioOverview({ list, demo }: { list: { address: string; portfolio: Portfolio }[]; demo: boolean }) {
  const items = useMemo(() => itemsOf(list), [list])
  const [platforms, setPlatforms] = useState<PlatformType[]>([])
  const [venues, setVenues] = useState<string[]>([])
  const [view, setView] = useState<"positions" | "map">("positions")
  const shown = applyFilters(items, { platforms, venues })
  const allVenues = [...new Set(items.map((i) => i.venue))]
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])

  return (
    <section className="space-y-5 rounded-2xl border border-raised bg-panel/40 p-4 sm:p-5" aria-labelledby="overview-title" data-testid="portfolio-overview">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="overview-title" className="text-sm text-muted-foreground">
            Total value{platforms.length + venues.length > 0 ? " (filtered)" : ""}
          </h2>
          <p className="font-figure text-3xl font-semibold tracking-tight sm:text-4xl" data-testid="overview-total">
            {formatUsd(totalUsd(shown))}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {shown.length} positions · gross, longs and shorts added{demo ? " · Demo data" : ""}
          </p>
        </div>
        <div className="flex gap-1 rounded-lg bg-background/60 p-0.5" role="group" aria-label="View">
          <ViewButton on={view === "positions"} onClick={() => setView("positions")} icon={<LayoutGrid className="size-4" />} label="Positions" />
          <ViewButton on={view === "map"} onClick={() => setView("map")} icon={<Network className="size-4" />} label="Link map" />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Platform type">
          <Chip on={platforms.length === 0} onClick={() => setPlatforms([])} label="All platforms" testId="filter-all" />
          {PLATFORM_TYPES.map((t) => {
            const n = items.filter((i) => i.platform === t).length
            const none = PLATFORM_SOURCE[t] === null
            return (
              <Chip
                key={t}
                on={platforms.includes(t)}
                onClick={() => setPlatforms((p) => toggle(p, t))}
                label={PLATFORM_LABEL[t]}
                count={n}
                disabled={none}
                title={none ? "No connector yet" : PLATFORM_SOURCE[t]!}
                testId={`filter-${t}`}
              />
            )
          })}
        </div>
        {allVenues.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Venue">
            <span className="mr-1 text-xs text-subtle">Venue</span>
            {allVenues.map((v) => (
              <Chip key={v} on={venues.includes(v)} onClick={() => setVenues((x) => toggle(x, v))} label={v} testId={`filter-venue-${v}`} mark={v.toLowerCase()} />
            ))}
          </div>
        )}
      </div>

      {view === "positions" ? (
        <Groups items={shown} multi={list.length > 1} />
      ) : (
        <Suspense fallback={<div className="h-[520px] animate-pulse rounded-xl bg-raised/30" />}>
          <LinkMap items={items} list={list} demo={demo} />
        </Suspense>
      )}

      <AnalysePanel items={items} list={list} demo={demo} />
    </section>
  )
}

function ViewButton({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? "bg-raised text-foreground" : "text-muted-foreground hover:text-foreground"}`}
      data-testid={`view-${label === "Positions" ? "positions" : "map"}`}
    >
      <span aria-hidden="true">{icon}</span>
      {label}
    </button>
  )
}

function Chip({
  on,
  onClick,
  label,
  count,
  disabled = false,
  title,
  testId,
  mark,
}: {
  on: boolean
  onClick: () => void
  label: string
  count?: number
  disabled?: boolean
  title?: string
  testId: string
  mark?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      title={title}
      data-testid={testId}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45 ${
        on ? "border-accent/50 bg-accent/10 text-foreground" : "border-raised text-muted-foreground hover:text-foreground"
      }`}
    >
      {mark && <BrandMark id={mark} className="size-4 rounded" />}
      {label}
      {count !== undefined && <span className="font-figure text-subtle">{disabled ? "soon" : count}</span>}
    </button>
  )
}

function Groups({ items, multi }: { items: Item[]; multi: boolean }) {
  const groups = byPlatform(items)
  if (groups.length === 0) return <p className="py-6 text-sm text-muted-foreground">Nothing matches these filters.</p>
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {groups.map((g) => (
        <section key={g.platform} className="rounded-xl border border-border bg-background/40" aria-label={PLATFORM_LABEL[g.platform]} data-testid={`platform-${g.platform}`}>
          <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2.5">
              <BrandMark id="hyperliquid" className="size-7 rounded-lg" />
              <div>
                <h3 className="text-sm font-semibold">{PLATFORM_LABEL[g.platform]}</h3>
                <p className="text-xs text-muted-foreground">{PLATFORM_SOURCE[g.platform]}</p>
              </div>
            </div>
            <span className="font-figure text-sm font-medium">{formatUsd(g.totalUsd)}</span>
          </header>
          <ul className="divide-y divide-border">
            {g.items.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm" data-testid="overview-item">
                <div className="min-w-0">
                  <span className="font-medium">{i.coin}</span>{" "}
                  <span className={`text-xs ${i.side === "short" ? "text-status-drifting" : "text-status-healthy"}`}>{i.side}</span>
                  {multi && <span className="ml-2 font-figure text-xs text-subtle">{i.address === "demo" ? "demo" : shortAddress(i.address)}</span>}
                </div>
                <span className="font-figure">{money(i.valueUsd)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

type Suggestion = { address: string; draft: Draft; state: "open" | "rejected" | "sending"; size: string }

// "Analyse portfolio": concentration, unhedged exposure, drift and funding, plus one suggested fix per drifted
// hedge (M6-checked against your Permissions). Accept states it in a chat for your approval; Adjust changes its size.
function AnalysePanel({ items, list, demo }: { items: Item[]; list: { address: string; portfolio: Portfolio }[]; demo: boolean }) {
  const navigate = useNavigate()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])

  function run() {
    const rules = loadPermissions()
    const a = analysePortfolio(items, list, rules.driftPct)
    setAnalysis(a)
    setSuggestions(
      a.drifted.slice(0, 3).flatMap(({ address, group }) => {
        const d = draftHedgeFix(group, policyFor(rules), undefined, Date.now())
        return d ? [{ address, draft: d, state: "open" as const, size: String(Math.round(d.notionalUsd)) }] : []
      }),
    )
  }

  async function accept(s: Suggestion, adjusted: boolean) {
    setSuggestions((xs) => xs.map((x) => (x === s ? { ...x, state: "sending" } : x)))
    const session = createSession(Date.now())
    saveSession(session)
    navigate(`/app/c/${session.id}`)
    const size = adjusted ? Number(s.size) : undefined
    await fixFromPortfolio(session.id, demo ? "Show me the demo portfolio" : `Check ${s.address}`, s.draft.underlying, size && size > 0 ? size : undefined)
  }

  return (
    <section className="space-y-4 rounded-xl border border-accent/25 bg-accent/5 p-4" aria-labelledby="analyse-title" data-testid="analyse">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="analyse-title" className="flex items-center gap-2 font-medium">
            <Sparkles className="size-4 text-accent" aria-hidden="true" /> Portfolio analysis
          </h3>
          <p className="text-xs text-muted-foreground">Rule-based, from the positions above and your Permissions. Nothing moves without your approval.</p>
        </div>
        <Button size="sm" className="rounded-full px-4" onClick={run} disabled={items.length === 0} data-testid="analyse-run">
          {analysis ? "Analyse again" : "Analyse portfolio"}
        </Button>
      </div>
      {analysis && (
        <>
          <dl className="grid gap-2 sm:grid-cols-2" data-testid="analyse-findings">
            {analysis.findings.map((f) => (
              <div key={f.id} className={`rounded-lg border px-3 py-2.5 text-sm ${f.tone === "warn" ? "border-status-drifting/30" : "border-border"}`} data-testid={`finding-${f.id}`}>
                <dt className={`text-xs font-medium ${f.tone === "warn" ? "text-status-drifting" : "text-status-healthy"}`}>{f.title}</dt>
                <dd className="mt-0.5">{f.text}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Suggested intents</h4>
            {suggestions.length === 0 && <p className="text-sm text-muted-foreground">No fix to suggest: nothing has drifted past your threshold.</p>}
            {suggestions.map((s) =>
              s.state === "rejected" ? (
                <p key={s.draft.id} className="text-xs text-subtle">
                  {s.draft.underlying} suggestion dismissed.
                </p>
              ) : (
                <article key={s.draft.id} className="space-y-2.5 rounded-lg border border-border bg-background/60 p-3 text-sm" data-testid={`suggestion-${s.draft.underlying}`}>
                  <p>{describeDraft(s.draft)}.</p>
                  <p className={`text-xs ${s.draft.decision.kind === "allow" ? "text-status-healthy" : "text-status-breached"}`}>
                    {s.draft.decision.kind === "allow" ? "Within your limits." : "Over your limits: Adjust the size, or it will be denied."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" onClick={() => void accept(s, false)} disabled={s.state === "sending"} data-testid={`suggestion-accept-${s.draft.underlying}`}>
                      {s.state === "sending" ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSuggestions((xs) => xs.map((x) => (x === s ? { ...x, state: "rejected" } : x)))}
                      data-testid={`suggestion-reject-${s.draft.underlying}`}
                    >
                      <X aria-hidden="true" /> Reject
                    </Button>
                    <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                      Size $
                      <input
                        type="number"
                        min={1}
                        value={s.size}
                        onChange={(e) => setSuggestions((xs) => xs.map((x) => (x === s ? { ...x, size: e.target.value } : x)))}
                        className="h-8 w-20 rounded-md border border-input bg-transparent px-2 font-figure text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Adjusted size for ${s.draft.underlying} in USD`}
                        data-testid={`suggestion-size-${s.draft.underlying}`}
                      />
                    </label>
                    <Button size="sm" variant="outline" onClick={() => void accept(s, true)} disabled={s.state === "sending"} data-testid={`suggestion-adjust-${s.draft.underlying}`}>
                      Adjust and accept
                    </Button>
                  </div>
                </article>
              ),
            )}
          </div>
        </>
      )}
    </section>
  )
}
