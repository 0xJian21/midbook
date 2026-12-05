import { useEffect, useState, type DragEvent, type ReactNode } from "react"
import { useApplySignal } from "@/useSignals"
import { Tabs } from "radix-ui"
import { GripVertical, LoaderCircle, Plus, RefreshCw, X } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { SIGNAL_MIME, type Signal } from "@/lib/signals/drop"
import { fetchFeed, sourceFromItem } from "@/lib/signals/news"
import { fetchTrending, headlineOdds } from "@/lib/signals/polymarket"
import { NEWS_SOURCE_NAMES, NEWS_SOURCES, SIGNAL_UNDERLYINGS, type NewsItem, type NewsSourceId, type TrendingMarket } from "@/lib/signals/types"

const drag = (signal: Signal) => (e: DragEvent) => {
  e.dataTransfer.setData(SIGNAL_MIME, JSON.stringify(signal))
  e.dataTransfer.setData("text/plain", signal.kind === "news" ? signal.source.url : signal.market.question)
  e.dataTransfer.effectAllowed = "copy"
}

// The right panel: News and Polymarket, read-only. Drag an item into the chat, or press + to add it.
export function SignalsPanel({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState("")
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="signals-panel">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <div>
          <h2 className="text-sm font-semibold">Signals</h2>
          <p className="text-xs text-muted-foreground">Drag into the chat, or press +.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close signals"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <Tabs.Root defaultValue="news" className="flex min-h-0 flex-1 flex-col">
        <Tabs.List className="mx-4 grid grid-cols-2 rounded-lg bg-background/60 p-0.5 text-sm" aria-label="Signal source">
          {[
            ["news", "News"],
            ["polymarket", "Polymarket"],
          ].map(([v, l]) => (
            <Tabs.Trigger
              key={v}
              value={v}
              className="rounded-md px-3 py-1.5 text-muted-foreground outline-none data-[state=active]:bg-raised data-[state=active]:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              data-testid={`signals-tab-${v}`}
            >
              {l}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <p role="status" className="min-h-5 px-4 pt-2 text-xs text-status-healthy" data-testid="signals-status">
          {status}
        </p>
        <Tabs.Content value="news" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 outline-none">
          <NewsTab onApplied={setStatus} />
        </Tabs.Content>
        <Tabs.Content value="polymarket" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 outline-none">
          <MarketsTab onApplied={setStatus} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  )
}

type Load<T> = { state: "loading" } | { state: "error"; message: string } | { state: "ok"; items: T[] }

function useLoad<T>(load: (signal: AbortSignal) => Promise<T[]>, deps: unknown[]) {
  const [state, setState] = useState<Load<T>>({ state: "loading" })
  const [n, setN] = useState(0)
  useEffect(() => {
    const ac = new AbortController()
    load(ac.signal).then(
      (items) => setState({ state: "ok", items }),
      (e: unknown) => !ac.signal.aborted && setState({ state: "error", message: e instanceof Error ? e.message : "Could not load." }),
    )
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n])
  return [state, () => (setState({ state: "loading" }), setN((x) => x + 1))] as const
}

function NewsTab({ onApplied }: { onApplied: (s: string) => void }) {
  const [outlet, setOutlet] = useState<NewsSourceId>("coindesk")
  const [load, retry] = useLoad<NewsItem>((signal) => fetchFeed(outlet, signal), [outlet])
  const apply = useApplySignal()
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Outlet">
        {NEWS_SOURCES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={outlet === s}
            onClick={() => setOutlet(s)}
            className={`rounded-full border px-2.5 py-0.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              outlet === s ? "border-accent/50 bg-accent/10 text-foreground" : "border-raised text-muted-foreground hover:text-foreground"
            }`}
          >
            {NEWS_SOURCE_NAMES[s]}
          </button>
        ))}
      </div>
      <Body load={load} retry={retry}>
        {(items) =>
          items.slice(0, 12).map((i) => {
            const signal: Signal = { kind: "news", source: sourceFromItem(i) }
            return (
              <Card
                key={i.url}
                signal={signal}
                onAdd={() => onApplied(apply(signal))}
                title={i.title}
                meta={`${i.sourceName}${i.publishedAt ? ` · ${new Date(i.publishedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}`}
                testId="signal-news"
              />
            )
          })
        }
      </Body>
    </div>
  )
}

function MarketsTab({ onApplied }: { onApplied: (s: string) => void }) {
  const [load, retry] = useLoad<TrendingMarket>((signal) => fetchTrending(SIGNAL_UNDERLYINGS, signal).then((t) => t.markets), [])
  const apply = useApplySignal()
  return (
    <Body load={load} retry={retry}>
      {(items) =>
        items.slice(0, 12).map((m) => {
          const odds = headlineOdds(m)
          const signal: Signal = { kind: "market", market: { question: m.question, outcome: odds.outcome, price: odds.price } }
          return (
            <Card
              key={m.id}
              signal={signal}
              onAdd={() => onApplied(apply(signal))}
              title={m.question}
              meta={`${m.underlying} · ${odds.outcome} ${Math.round(odds.price * 100)}%`}
              mark
              testId="signal-market"
            />
          )
        })
      }
    </Body>
  )
}

function Body<T>({ load, retry, children }: { load: Load<T>; retry: () => void; children: (items: T[]) => ReactNode }) {
  if (load.state === "loading")
    return (
      <p className="flex items-center gap-2 px-1 py-6 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
      </p>
    )
  if (load.state === "error")
    return (
      <div role="alert" className="space-y-2 rounded-xl border border-status-breached/30 bg-[#34141b] p-3 text-sm text-status-breached">
        <p>{load.message}</p>
        <button type="button" onClick={retry} className="inline-flex items-center gap-1.5 text-xs text-foreground underline-offset-4 hover:underline">
          <RefreshCw className="size-3" aria-hidden="true" /> Retry
        </button>
      </div>
    )
  if (load.items.length === 0) return <p className="px-1 py-6 text-sm text-muted-foreground">Nothing right now.</p>
  return <ul className="space-y-2">{children(load.items)}</ul>
}

function Card({ signal, onAdd, title, meta, mark = false, testId }: { signal: Signal; onAdd: () => void; title: string; meta: string; mark?: boolean; testId: string }) {
  return (
    <li
      draggable
      onDragStart={drag(signal)}
      data-testid={testId}
      className="group flex cursor-grab items-start gap-2 rounded-xl border border-border bg-background/50 p-2.5 transition-colors hover:border-[#24344f] active:cursor-grabbing"
    >
      <GripVertical className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden="true" />
      {mark && <BrandMark id="polymarket" className="size-6 rounded-md" />}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-3 text-sm leading-snug">{title}</p>
        <p className="mt-1 font-figure text-[11px] text-muted-foreground">{meta}</p>
      </div>
      <button
        type="button"
        onClick={onAdd}
        aria-label={`Add to chat: ${title}`}
        title="Add to chat"
        className="grid size-7 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}
