import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from "react"
import { Activity, Check, ExternalLink, LoaderCircle, Plus, RefreshCw, Search, Sparkles, X } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { Sparkline } from "@/Sparkline"
import { fetchPortfolio } from "@/lib/hyperliquid"
import { STABLECOINS, underlyingOf } from "@/lib/hedge"
import { SIGNAL_MIME, type Signal } from "@/lib/signals/drop"
import { aboutCoins, lastFeed, loadFeed, timeAgo, type Feed } from "@/lib/signals/feed"
import { sourceFromItem } from "@/lib/signals/news"
import { headlineOdds } from "@/lib/signals/polymarket"
import { marketAttachment, newsAttachment, tokenAttachment } from "@/lib/signals/attachments"
import { getSelected, setDragging, subscribeSelected, toggleSelected, MAX_SELECTED } from "@/lib/signals/selection"
import { tokenPrice } from "@/lib/signals/tokens"
import type { NewsItem, TrendingMarket, TrendingToken } from "@/lib/signals/types"
import type { ChatAttachment } from "@/lib/chatClient"
import { getWallet, subscribeWallet } from "@/lib/wallet"
import { parseWatchlist, watchlistKey } from "@/lib/watchlist"
import { Link } from "react-router"

type Tab = "all" | "news" | "predictions" | "tokens"
const TABS: [Tab, string][] = [
  ["all", "All"],
  ["news", "News"],
  ["predictions", "Predictions"],
  ["tokens", "Tokens"],
]
const PAGE = 12

type Entry = { kind: "news"; item: NewsItem } | { kind: "market"; m: TrendingMarket } | { kind: "token"; t: TrendingToken }

const keyOf = (e: Entry) => (e.kind === "news" ? `n:${e.item.url}` : e.kind === "market" ? `m:${e.m.id}` : `t:${e.t.id}`)
const attachmentOf = (e: Entry) => (e.kind === "news" ? newsAttachment(e.item) : e.kind === "market" ? marketAttachment(e.m) : tokenAttachment(e.t))
const textOf = (e: Entry) => (e.kind === "news" ? `${e.item.title} ${e.item.summary}` : e.kind === "market" ? e.m.question : `${e.t.symbol} ${e.t.name}`)

// News first, with a market and a token woven in every few stories, so "All" reads as one live feed.
function weave(f: Feed): Entry[] {
  const out: Entry[] = []
  const n = f.news.map((item) => ({ kind: "news", item }) as Entry)
  const m = f.markets.map((x) => ({ kind: "market", m: x }) as Entry)
  const t = f.tokens.map((x) => ({ kind: "token", t: x }) as Entry)
  while (n.length || m.length || t.length) {
    out.push(...n.splice(0, 2))
    if (m.length) out.push(m.shift()!)
    if (t.length && out.length % 3 === 0) out.push(t.shift()!)
    if (!n.length) out.push(...m.splice(0), ...t.splice(0))
  }
  return out
}

const drag = (signal: Signal | null, attachment?: ChatAttachment) => (e: DragEvent) => {
  if (!signal) return e.preventDefault()
  setDragging(attachment ?? null)
  e.dataTransfer.setData(SIGNAL_MIME, JSON.stringify(signal))
  e.dataTransfer.setData("text/plain", signal.kind === "news" ? signal.source.url : signal.market.question)
  e.dataTransfer.effectAllowed = "copy"
}

// The right panel (v4, after Kompose): live news, Polymarket markets and trending tokens in one searchable feed.
// Tick a card to attach it to the next message (several at once), or drag it into the chat.
export function SignalsPanel({ onClose }: { onClose: () => void }) {
  const [feed, setFeed] = useState<{ state: "loading" } | { state: "ok"; feed: Feed } | { state: "error" }>(() => {
    const last = lastFeed()
    return last ? { state: "ok", feed: last } : { state: "loading" }
  })
  const [tab, setTab] = useState<Tab>("all")
  const [query, setQuery] = useState("")
  const [shown, setShown] = useState(PAGE)
  const [holdings, setHoldings] = useState<
    { state: "idle" } | { state: "loading" } | { state: "ok"; coins: string[] } | { state: "error"; text: string; link?: boolean }
  >({ state: "idle" })
  const [status, setStatus] = useState("")
  const selected = useSyncExternalStore(subscribeSelected, getSelected)
  const wallet = useSyncExternalStore(subscribeWallet, getWallet)
  const sentinel = useRef<HTMLLIElement>(null)

  const load = (force = false) => {
    // A feed already on screen stays while the fresh one loads.
    setFeed((x) => (x.state === "ok" && !force ? x : { state: "loading" }))
    loadFeed(force).then(
      (f) => setFeed(f.news.length + f.markets.length + f.tokens.length ? { state: "ok", feed: f } : { state: "error" }),
      () => setFeed({ state: "error" }),
    )
  }
  // oxlint-disable-next-line react/set-state-in-effect -- the initial feed load
  useEffect(() => load(), [])

  const entries = useMemo(() => {
    if (feed.state !== "ok") return []
    const all = weave(feed.feed)
    const q = query.trim().toLowerCase()
    return all.filter((e) => {
      if (tab === "news" && e.kind !== "news") return false
      if (tab === "predictions" && e.kind !== "market") return false
      if (tab === "tokens" && e.kind !== "token") return false
      if (q && !textOf(e).toLowerCase().includes(q)) return false
      if (holdings.state === "ok" && !(e.kind === "market" ? holdings.coins.includes(e.m.underlying) : e.kind === "token" ? holdings.coins.includes(e.t.symbol) : aboutCoins(textOf(e), holdings.coins))) return false
      return true
    })
  }, [feed, tab, query, holdings])

  // oxlint-disable-next-line react/set-state-in-effect -- back to the first page when the filters change
  useEffect(() => setShown(PAGE), [tab, query, holdings])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((xs) => xs.some((x) => x.isIntersecting) && setShown((n) => n + PAGE), { rootMargin: "200px" })
    io.observe(el)
    return () => io.disconnect()
  }, [entries, shown])

  async function analyse() {
    if (holdings.state === "ok") return setHoldings({ state: "idle" })
    // Every counted wallet in your book, else the signed-in wallet.
    const book = parseWatchlist(localStorage.getItem(watchlistKey())).filter((w) => w.included).map((w) => w.address)
    const addresses = book.length ? book : wallet ? [wallet.address] : []
    if (addresses.length === 0) return setHoldings({ state: "error", text: "No wallet is linked yet. Add one to match the feed to your holdings.", link: true })
    setHoldings({ state: "loading" })
    try {
      const all = await Promise.all(addresses.map((a) => fetchPortfolio(a, AbortSignal.timeout(10_000))))
      const coins = [...new Set(all.flatMap((p) => [...p.positions.map((x) => x.coin), ...p.balances.map((b) => underlyingOf(b.coin))]))].filter((c) => !STABLECOINS.has(c))
      setHoldings(
        coins.length
          ? { state: "ok", coins }
          : { state: "error", text: `${addresses.length === 1 ? "That wallet holds" : "Those wallets hold"} no coins on Hyperliquid yet, so the full feed stays on.`, link: true },
      )
    } catch {
      setHoldings({ state: "error", text: "Could not read your positions just now." })
    }
  }

  function toggle(e: Entry) {
    if (!toggleSelected(attachmentOf(e))) setStatus(`Up to ${MAX_SELECTED} at a time.`)
    else setStatus("")
  }
  const isOn = (e: Entry) => selected.some((a) => (a.kind === "news" ? `n:${a.url}` : a.kind === "market" ? `m:${a.id}` : `t:${a.id}`) === keyOf(e))

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="signals-panel">
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Activity className="size-4 text-accent" aria-hidden="true" /> Signals
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close signals"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-2.5 px-3">
        <label className="flex h-9 items-center gap-2 rounded-xl border border-raised bg-background/60 px-3 text-sm focus-within:ring-2 focus-within:ring-ring">
          <Search className="size-4 shrink-0 text-subtle" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a coin, market or headline"
            aria-label="Search signals"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle"
            data-testid="signals-search"
          />
        </label>
        <div className="flex items-center gap-1" role="tablist" aria-label="Signal type">
          {TABS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={tab === v}
              onClick={() => setTab(v)}
              className={`rounded-full px-2.5 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab === v ? "bg-raised text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              data-testid={`signals-tab-${v}`}
            >
              {l}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void analyse()}
          aria-pressed={holdings.state === "ok"}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
            holdings.state === "ok" ? "border-accent/50 bg-accent/10 text-foreground" : "border-raised text-foreground/90 hover:bg-raised/60"
          }`}
          data-testid="signals-analyse"
        >
          {holdings.state === "loading" ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4 text-accent" aria-hidden="true" />}
          {holdings.state === "ok" ? `Your holdings: ${holdings.coins.slice(0, 4).join(", ")}` : "Analyse my portfolio"}
          {holdings.state === "ok" && <X className="size-3.5 text-subtle" aria-label="Show everything" />}
        </button>
        {holdings.state === "error" ? (
          <div role="alert" className="relative rounded-xl border border-raised bg-panel p-3 pr-9 text-sm shadow-lg" data-testid="signals-notice">
            <p className="text-foreground/90">{holdings.text}</p>
            {holdings.link && (
              <Link to="/app/portfolio" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background hover:opacity-90" data-testid="signals-link-wallet">
                <Plus className="size-3.5" aria-hidden="true" /> Link a wallet
              </Link>
            )}
            <button
              type="button"
              onClick={() => setHoldings({ state: "idle" })}
              aria-label="Dismiss"
              className="absolute top-2 right-2 grid size-6 place-items-center rounded-full text-subtle outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              data-testid="signals-notice-dismiss"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <p role="status" className="min-h-4 text-xs text-muted-foreground" data-testid="signals-status">
            {status}
          </p>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {feed.state === "loading" ? (
          <ul className="space-y-2" aria-label="Loading signals">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="h-24 animate-pulse rounded-xl bg-raised/40" />
            ))}
          </ul>
        ) : feed.state === "error" ? (
          <div role="alert" className="space-y-2 rounded-xl border border-raised p-3 text-sm text-muted-foreground">
            <p>Signals are unavailable right now.</p>
            <button type="button" onClick={() => load(true)} className="inline-flex items-center gap-1.5 text-xs text-foreground underline-offset-4 hover:underline">
              <RefreshCw className="size-3" aria-hidden="true" /> Retry
            </button>
          </div>
        ) : entries.length === 0 ? (
          <p className="px-1 py-6 text-sm text-muted-foreground">Nothing matches.</p>
        ) : (
          <ul className="space-y-2" data-testid="signals-feed">
            {entries.slice(0, shown).map((e) => (
              <Card key={keyOf(e)} e={e} on={isOn(e)} onToggle={() => toggle(e)} />
            ))}
            {shown < entries.length && <li ref={sentinel} className="h-8" aria-hidden="true" />}
          </ul>
        )}
      </div>
    </div>
  )
}

// One obvious toggle per card: "Add to chat" puts it on your next message, "Added" takes it off again.
function Tick({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={(ev) => {
        ev.stopPropagation()
        onToggle()
      }}
      aria-pressed={on}
      aria-label={on ? `Remove from chat: ${label}` : `Add to chat: ${label}`}
      className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
        on ? "bg-foreground text-background" : "bg-raised/70 text-muted-foreground hover:text-foreground"
      }`}
      data-testid="signal-tick"
    >
      {on ? <Check className="size-3.5" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />}
      {on ? "Added" : "Add"}
    </button>
  )
}

// The source, in a new tab: a small icon beside the item, so a click on the card itself only adds or removes it.
function SourceLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(ev) => ev.stopPropagation()}
      aria-label={`Open the source: ${label}`}
      title="Open the source"
      className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      data-testid="signal-source"
    >
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  )
}

function Card({ e, on, onToggle }: { e: Entry; on: boolean; onToggle: () => void }) {
  const ring = on ? "border-foreground/70" : "border-border hover:border-[#24344f]"
  if (e.kind === "news") {
    const i = e.item
    return (
      <li draggable onDragStart={drag({ kind: "news", source: sourceFromItem(i) }, newsAttachment(i))} onDragEnd={() => setDragging(null)} onClick={onToggle} className={`cursor-pointer rounded-xl border bg-background/50 p-3 transition-colors ${ring}`} data-testid="signal-news">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/80">{i.sourceName}</span>
          <span>{timeAgo(i.publishedAt)}</span>
          <span className="ml-auto rounded-full bg-raised/70 px-2 py-0.5">News</span>
          <SourceLink href={i.url} label={i.title} />
          <Tick on={on} onToggle={onToggle} label={i.title} />
        </div>
        <div className="mt-2 flex gap-3">
          <p className="min-w-0 flex-1 text-sm leading-snug font-medium">
            <span className="line-clamp-3">{i.title}</span>
          </p>
          {i.image && <img src={i.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-lg object-cover" data-testid="signal-image" />}
        </div>
      </li>
    )
  }
  if (e.kind === "market") {
    const m = e.m
    const top = [...m.outcomes].sort((a, b) => b.price - a.price).slice(0, 2)
    const odds = headlineOdds(m)
    return (
      <li
        draggable
        onDragStart={drag({ kind: "market", market: { question: m.question, outcome: odds.outcome, price: odds.price } }, marketAttachment(m))}
        onDragEnd={() => setDragging(null)}
        onClick={onToggle}
        className={`cursor-pointer rounded-xl border bg-background/50 p-3 transition-colors ${ring}`}
        data-testid="signal-market"
      >
        <div className="flex items-start gap-2.5">
          {m.image ? <img src={m.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-9 shrink-0 rounded-lg object-cover" /> : <BrandMark id="polymarket" className="size-9 rounded-lg" />}
          <p className="min-w-0 flex-1 text-sm leading-snug font-medium">{m.question}</p>
          <SourceLink href={m.url} label={m.question} />
          <Tick on={on} onToggle={onToggle} label={m.question} />
        </div>
        <ul className="mt-2.5 space-y-1 text-sm">
          {top.map((o) => (
            <li key={o.name} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-foreground/70" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-foreground/85">{o.name}</span>
              <span className="font-figure font-semibold">{Math.round(o.price * 100)}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>${Math.round(m.volume24h).toLocaleString("en-US")} traded today</span>
          <span className="font-medium text-foreground/80">Polymarket</span>
        </p>
      </li>
    )
  }
  const t = e.t
  return (
    <li onClick={onToggle} className={`cursor-pointer rounded-xl border bg-background/50 p-3 transition-colors ${ring}`} data-testid="signal-token">
      <div className="flex items-center gap-2.5">
        {t.image ? <img src={t.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-7 shrink-0 rounded-full" /> : <span className="size-7 rounded-full bg-raised" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{t.symbol}</p>
          <p className="truncate text-[11px] text-muted-foreground">{t.name} · trending</p>
        </div>
        <Sparkline values={t.sparkline} />
        <div className="text-right">
          <p className="font-figure text-sm">{tokenPrice(t.priceUsd)}</p>
          {t.change24h !== null && <p className={`font-figure text-[11px] ${t.change24h >= 0 ? "text-status-healthy" : "text-status-breached"}`}>{`${t.change24h >= 0 ? "+" : ""}${t.change24h.toFixed(1)}%`}</p>}
        </div>
        <Tick on={on} onToggle={onToggle} label={t.symbol} />
      </div>
    </li>
  )
}
