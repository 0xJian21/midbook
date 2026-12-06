import { useEffect, useState } from "react"
import { ExternalLink, Newspaper, Sparkles } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { byCategory, byPlatformName, CATEGORY_COLOR, type Mover, type Slice } from "@/lib/breakdown"
import { formatUsd } from "@/lib/hedge"
import type { Finding, Item } from "@/lib/portfolioModel"
import type { PredictionPosition } from "@/lib/predictions"
import { aboutCoins, loadFeed, timeAgo } from "@/lib/signals/feed"
import type { NewsItem } from "@/lib/signals/types"

// Portfolio v4 overview pieces, after Jupiter's portfolio [09][10]: breakdown bar, top holdings, gainers and losers,
// insights and a news column. Every figure comes from the loaded positions.
const PLATFORM_COLOR = ["#7c6cf2", "#8fb4d8", "#c6d96b", "#e7a35b", "#5bc0be"]
const pct = (x: number) => `${x.toFixed(1)}%`
const signedUsd = (x: number) => `${x >= 0 ? "+" : "−"}${formatUsd(Math.abs(x))}`

export function Card({ title, aside, children, testId }: { title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; testId?: string }) {
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-raised bg-panel/50 p-4 sm:p-5" data-testid={testId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function CoinMark({ coin, className = "size-8" }: { coin: string; className?: string }) {
  const hue = [...coin].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white ${className}`}
      style={{ background: `linear-gradient(135deg, hsl(${hue} 55% 42%), hsl(${(hue + 40) % 360} 55% 28%))` }}
      aria-hidden="true"
    >
      {coin.slice(0, 4)}
    </span>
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
                {formatUsd(p.usd)} <span className="text-subtle">{pct(p.pct)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

export function TopHoldings({ items, predictions }: { items: Item[]; predictions: PredictionPosition[] }) {
  const rows = [
    ...items.map((i) => ({ id: i.id, coin: i.coin, sub: i.platform === "spot" ? "Spot · Hyperliquid" : `Perp ${i.side} · Hyperliquid`, usd: i.valueUsd ?? 0 })),
    ...predictions.map((p) => ({ id: p.id, coin: p.outcome, sub: p.title, usd: p.valueUsd })),
  ]
    .sort((a, b) => b.usd - a.usd)
    .slice(0, 6)
  return (
    <Card title="Top holdings" testId="top-holdings">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing held yet.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3" data-testid="top-holding">
              <CoinMark coin={r.coin} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.coin}</p>
                <p className="truncate text-xs text-muted-foreground">{r.sub}</p>
              </div>
              <span className="font-figure">{formatUsd(r.usd)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// Gainers and losers as a heat map: each tile is sized by how much the coin moved these positions today.
export function Movers({ movers }: { movers: Mover[] }) {
  const top = movers.slice(0, 6)
  return (
    <Card title="Gainers and losers" aside={<span className="text-xs text-muted-foreground">24h</span>} testId="movers">
      {top.length === 0 ? (
        <p className="text-sm text-muted-foreground">No price moves to show yet.</p>
      ) : (
        <div className="grid h-56 grid-cols-3 grid-rows-3 gap-1.5">
          {top.map((m, i) => {
            const up = m.pnlUsd >= 0
            return (
              <div
                key={m.coin}
                className={`grid min-w-0 place-items-center overflow-hidden rounded-lg p-1.5 text-center ${i === 0 ? "col-span-2 row-span-2" : ""} ${up ? "bg-status-healthy/25" : "bg-status-breached/30"}`}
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
      )}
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
            <p className={`text-xs font-medium ${f.tone === "warn" ? "text-status-drifting" : "text-status-healthy"}`}>{f.title}</p>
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
    void loadFeed().then((f) => {
      if (!live) return
      const about = f.news.filter((n) => aboutCoins(`${n.title} ${n.summary}`, key.split(",")))
      setNews((about.length >= 3 ? about : f.news).slice(0, 5))
    })
    return () => {
      live = false
    }
  }, [key])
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
      ) : news.length === 0 ? (
        <p className="text-sm text-muted-foreground">No news right now.</p>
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

export function HoldingsTable({ items }: { items: Item[] }) {
  const rows = items.filter((i) => i.platform === "spot").sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
  return (
    <CategoryTable title="Holdings" venue="hyperliquid" total={rows.reduce((s, r) => s + (r.valueUsd ?? 0), 0)} testId="table-holdings" empty="No spot holdings.">
      {rows.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-2 text-left font-normal">Token</th>
              <th className="py-2 text-right font-normal">Amount</th>
              <th className="py-2 text-right font-normal">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.id} data-testid="holding-row">
                <td className="py-2.5">
                  <span className="flex items-center gap-2.5">
                    <CoinMark coin={r.coin} className="size-7" />
                    {r.coin}
                  </span>
                </td>
                <td className="py-2.5 text-right font-figure">{r.size.toLocaleString("en-US", { maximumFractionDigits: 4 })}</td>
                <td className="py-2.5 text-right font-figure">{r.valueUsd === null ? "—" : formatUsd(r.valueUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </CategoryTable>
  )
}

export function PredictionsTable({ predictions, failed }: { predictions: PredictionPosition[]; failed: boolean }) {
  return (
    <CategoryTable
      title="Predictions"
      venue="polymarket"
      total={predictions.reduce((s, p) => s + p.valueUsd, 0)}
      testId="table-predictions"
      empty={failed ? "Polymarket did not answer. Try again in a minute." : "No Polymarket positions in these wallets."}
    >
      {predictions.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-2 text-left font-normal">Market</th>
                <th className="py-2 text-right font-normal">Shares</th>
                <th className="py-2 text-right font-normal">Avg → now</th>
                <th className="py-2 text-right font-normal">Value</th>
                <th className="py-2 text-right font-normal">P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {predictions.map((p) => (
                <tr key={p.id} data-testid="prediction-row">
                  <td className="max-w-64 py-2.5">
                    <span className="flex items-center gap-2.5">
                      {p.icon ? <img src={p.icon} alt="" referrerPolicy="no-referrer" className="size-7 rounded-md object-cover" /> : <BrandMark id="polymarket" className="size-7 rounded-md" />}
                      <span className="min-w-0">
                        <span className="line-clamp-1">{p.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {p.outcome}
                          {p.url && (
                            <a href={p.url} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 text-accent hover:underline">
                              Open <ExternalLink className="size-3" aria-hidden="true" />
                            </a>
                          )}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-figure">{p.shares.toFixed(1)}</td>
                  <td className="py-2.5 text-right font-figure">
                    {Math.round(p.avgPrice * 100)}¢ → {Math.round(p.price * 100)}¢
                  </td>
                  <td className="py-2.5 text-right font-figure">{formatUsd(p.valueUsd)}</td>
                  <td className={`py-2.5 text-right font-figure ${p.pnlUsd >= 0 ? "text-status-healthy" : "text-status-breached"}`}>{signedUsd(p.pnlUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </CategoryTable>
  )
}

function CategoryTable({ title, venue, total, empty, testId, children }: { title: string; venue: string; total: number; empty: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-raised bg-panel/50 p-4 sm:p-5" aria-label={title} data-testid={testId}>
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-base font-semibold">
          <BrandMark id={venue} className="size-6 rounded-md" />
          {title}
        </h2>
        <span className="font-figure text-sm">{formatUsd(total)}</span>
      </header>
      {children || <p className="py-2 text-sm text-muted-foreground">{empty}</p>}
    </section>
  )
}
