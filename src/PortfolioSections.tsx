import { useEffect, useState } from "react"
import { Link } from "react-router"
import { Newspaper, Sparkles } from "lucide-react"
import { StatusChip } from "@/StatusChip"
import { TokenIcon } from "@/TokenIcon"
import { byCategory, byPlatformName, CATEGORY_COLOR, type Mover, type Slice } from "@/lib/breakdown"
import { heroSignedUsd } from "@/lib/format"
import { formatUsd, type HedgeGroup } from "@/lib/hedge"
import { groupStatus, legsText } from "@/lib/portfolioRows"
import { signedUsd } from "@/lib/predictionHedge"
import type { Finding, Item } from "@/lib/portfolioModel"
import type { PredictionPosition } from "@/lib/predictions"
import { aboutCoins, loadFeed, timeAgo } from "@/lib/signals/feed"
import type { NewsItem } from "@/lib/signals/types"

// Portfolio v4 overview pieces, after Jupiter's portfolio [09][10]: breakdown bar, top holdings, gainers and losers,
// insights and a news column. Every figure comes from the loaded positions.
const PLATFORM_COLOR = ["var(--color-long)", "var(--color-short)", "var(--color-info)", "var(--color-muted-foreground)"]
const pct = (x: number) => `${x.toFixed(1)}%`

export function Card({ title, aside, children, testId }: { title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; testId?: string }) {
  return (
    <section className="card min-w-0 space-y-4 p-4 sm:p-6" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Breakdown({ items, predictions }: { items: Item[]; predictions: PredictionPosition[] }) {
  const [by, setBy] = useState<"category" | "platform">("category")
  const parts: Slice<string>[] = by === "category" ? byCategory(items, predictions) : byPlatformName(items, predictions)
  const color = (s: Slice<string>, i: number) => (by === "category" ? CATEGORY_COLOR[s.key as keyof typeof CATEGORY_COLOR] : PLATFORM_COLOR[i % PLATFORM_COLOR.length])
  return (
    <Card
      title="Breakdown"
      testId="breakdown"
      aside={
        <div className="flex gap-0.5 rounded-lg bg-background/60 p-0.5 text-xs" role="group" aria-label="Breakdown by">
          {(["category", "platform"] as const).map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={by === b}
              onClick={() => setBy(b)}
              className={`rounded-md px-2.5 py-1 capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring ${by === b ? "bg-raised text-foreground" : "text-muted-foreground"}`}
              data-testid={`breakdown-${b}`}
            >
              {b}
            </button>
          ))}
        </div>
      }
    >
      <div className="flex h-3 overflow-hidden rounded-full bg-raised" role="img" aria-label={parts.map((p) => `${p.label} ${pct(p.pct)}`).join(", ")}>
        {parts.map((p, i) => (
          <span key={p.key} style={{ width: `${p.pct}%`, background: color(p, i) }} className="h-full first:rounded-l-full last:rounded-r-full" />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        {parts.map((p, i) => (
          <li key={p.key} className="flex items-start gap-2" data-testid={`breakdown-${p.key}`}>
            <span className="mt-1.5 size-2 rounded-full" style={{ background: color(p, i) }} aria-hidden="true" />
            <span>
              {p.label}
              <span className="block font-figure text-xs text-muted-foreground">
                {formatUsd(p.usd)} <span className="text-muted-foreground">{pct(p.pct)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

// The three biggest hedge groups, each with the same status chip as the Positions tab.
export function TopGroups({ groups }: { groups: HedgeGroup[] }) {
  const top = groups
    .filter((g) => g.hedged)
    .sort((a, b) => Math.max(b.spotNotional ?? 0, b.perpShortNotional) - Math.max(a.spotNotional ?? 0, a.perpShortNotional))
    .slice(0, 3)
  return (
    <Card
      title="Top groups"
      testId="top-groups"
      aside={
        <Link to="/app/portfolio?tab=positions" className="text-meta text-accent underline-offset-2 hover:underline" data-testid="top-groups-link">
          View positions
        </Link>
      }
    >
      {top.length === 0 ? (
        <p className="text-body text-muted-foreground">No spot + perp short pairs yet.</p>
      ) : (
        <ul className="space-y-3">
          {top.map((g) => {
            const s = groupStatus(g)
            return (
              <li key={g.underlying} className="flex items-center gap-3" data-testid="top-group">
                <TokenIcon coin={g.underlying} className="size-7" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-medium">{g.underlying}</p>
                  <p className="truncate text-meta text-muted-foreground">{s ? s.reason : legsText(g)}</p>
                </div>
                {s && <StatusChip status={s.status} />}
                <span className="num text-num">{g.spotNotional === null ? "—" : heroSignedUsd(g.spotNotional - g.perpShortNotional)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// Gainers and losers as a heat map: each tile is sized by how much the coin moved these positions today.
export function Movers({ movers }: { movers: Mover[] }) {
  const top = movers.slice(0, 6)
  if (top.length === 0) return null
  return (
    <Card title="Gainers and losers" aside={<span className="text-meta text-muted-foreground">24h</span>} testId="movers">
      <div className="grid h-56 grid-cols-3 grid-rows-3 gap-1.5">
          {top.map((m, i) => {
            const up = m.pnlUsd >= 0
            return (
              <div
                key={m.coin}
                className={`grid min-w-0 place-items-center overflow-hidden rounded-lg p-1.5 text-center ${i === 0 ? "col-span-2 row-span-2" : ""} ${up ? "bg-long/20" : "bg-short/30"}`}
                data-testid={`mover-${m.coin}`}
              >
                <div className="min-w-0">
                  <p className={`truncate font-semibold ${i === 0 ? "text-lg" : "text-sm"}`}>{m.coin}</p>
                  <p className={`whitespace-nowrap font-figure ${i === 0 ? "text-base" : "text-xs"}`}>{signedUsd(m.pnlUsd)}</p>
                  <p className="whitespace-nowrap font-figure text-[11px] text-muted-foreground">
                    {m.changePct >= 0 ? "+" : ""}
                    {m.changePct.toFixed(2)}%
                  </p>
                </div>
              </div>
            )
          })}
      </div>
    </Card>
  )
}

export function Insights({ findings }: { findings: Finding[] }) {
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="size-4 text-accent" aria-hidden="true" /> Insights
        </span>
      }
      testId="insights"
    >
      <ul className="space-y-3 text-sm">
        {findings.map((f) => (
          <li key={f.id} data-testid={`insight-${f.id}`}>
            <p className="flex items-center gap-2 caps-label">
              {f.title}
              {f.id === "drift" && f.tone === "warn" && <StatusChip status="drifting" />}
            </p>
            <p className="mt-0.5">{f.text}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

// News about the coins held, from the same live feed as the signals panel.
export function NewsColumn({ coins }: { coins: string[] }) {
  const [news, setNews] = useState<NewsItem[] | null>(null)
  const key = coins.join(",")
  useEffect(() => {
    let live = true
    loadFeed().then(
      (f) => {
        if (!live) return
        const about = f.news.filter((n) => aboutCoins(`${n.title} ${n.summary}`, key.split(",")))
        setNews((about.length >= 3 ? about : f.news).slice(0, 5))
      },
      () => live && setNews([]),
    )
    return () => {
      live = false
    }
  }, [key])
  if (news !== null && news.length === 0) return null
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Newspaper className="size-4 text-muted-foreground" aria-hidden="true" /> News
        </span>
      }
      testId="portfolio-news"
    >
      {news === null ? (
        <div className="h-40 animate-pulse rounded-xl bg-raised/30" />
      ) : (
        <ul className="space-y-4">
          {news.map((n) => (
            <li key={n.url}>
              <a href={n.url} target="_blank" rel="noopener noreferrer" className="group flex gap-3 outline-none" data-testid="portfolio-news-item">
                {n.image && <img src={n.image} alt="" referrerPolicy="no-referrer" className="size-12 shrink-0 rounded-lg object-cover" />}
                <span className="min-w-0">
                  <span className="text-xs text-muted-foreground">
                    {n.sourceName} · {timeAgo(n.publishedAt)}
                  </span>
                  <span className="line-clamp-2 text-sm group-hover:underline">{n.title}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
