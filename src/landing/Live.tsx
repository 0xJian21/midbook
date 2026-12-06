import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowUp, Check, CircleCheck, KeyRound, LoaderCircle, MousePointer2, Paperclip, ShieldCheck, Wallet } from "lucide-react"
import mascot from "@/assets/midbook-mascot-idle.svg"
import { BrandMark } from "@/BrandMark"
import { formatUsd } from "@/lib/hedge"
import { fetchMid } from "@/lib/hyperliquid"
import { hedgeMarkets, hedgingOutcome, paysOf } from "@/lib/predictionHedge"
import { loadFeed, timeAgo } from "@/lib/signals/feed"
import type { NewsItem, TrendingMarket } from "@/lib/signals/types"

// The landing's v4 sections. Connect and Ask are scripted walk-throughs of the app (they loop while on screen);
// News and Signals read the same live sources as the app: RSS pictures, Hyperliquid mids, Polymarket odds.

// Steps through 0..n-1 every `ms` while the element is on screen, then holds the last step and starts over.
function useSteps(n: number, ms: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!seen) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(n - 1)
      return
    }
    const t = setTimeout(() => setStep((s) => (s >= n - 1 ? 0 : s + 1)), step >= n - 1 ? ms * 3 : ms)
    return () => clearTimeout(t)
  }, [seen, step, n, ms])
  return { ref, step }
}

const show = (on: boolean) => `transition-all duration-500 ${on ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`

function Cursor({ at }: { at: { x: string; y: string } }) {
  return (
    <MousePointer2
      className="pointer-events-none absolute z-20 size-5 fill-white text-[#0b1020] drop-shadow transition-all duration-700 ease-out"
      style={{ left: at.x, top: at.y }}
      aria-hidden="true"
    />
  )
}

// ---------- S2 Connect: sign in, a wallet signs, a watch-only wallet by nickname, venues turn Active ----------

const VENUES = [
  { id: "hyperliquid", name: "Hyperliquid" },
  { id: "polymarket", name: "Polymarket" },
  { id: "uniswap", name: "Uniswap" },
  { id: "hedera", name: "Hedera" },
  { id: "ens", name: "ENS" },
]

export function ConnectFlow() {
  // 0 idle, 1 click sign in, 2 wallet signs, 3 signed in, 4 watch-only added, 5..9 venues on
  const { ref, step } = useSteps(10, 900)
  const cursor = [
    { x: "70%", y: "80%" },
    { x: "32%", y: "21%" },
    { x: "60%", y: "40%" },
    { x: "60%", y: "40%" },
    { x: "80%", y: "40%" },
    ...VENUES.map((_, i) => ({ x: "88%", y: `${60 + i * 7.2}%` })),
  ][step]
  return (
    <div ref={ref} className="l-panel relative overflow-hidden p-5 sm:p-6" data-testid="connect-flow" data-step={step} data-reveal>
      <Cursor at={cursor} />
      <div className="flex items-center gap-3">
        <button type="button" tabIndex={-1} className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${step >= 3 ? "bg-[#0e2a24] text-[#2dd4a7]" : "bg-[#e8eef6] text-[#0b1020]"} ${step === 1 ? "scale-95" : ""}`}>
          {step >= 3 ? (
            <span className="flex items-center gap-1.5">
              <Check className="size-4" aria-hidden="true" /> Signed in
            </span>
          ) : (
            "Sign in, no gas"
          )}
        </button>
        <span className="text-xs text-[#8b99ae]">Email or wallet</span>
      </div>
      <div className={`absolute inset-x-5 top-16 z-10 rounded-xl border border-white/15 bg-[#0b1220] p-3 text-sm shadow-2xl sm:inset-x-6 ${show(step === 2)}`} aria-hidden={step !== 2}>
        <p className="flex items-center gap-2 font-medium">
          <Wallet className="size-4 text-[#6e8bff]" aria-hidden="true" /> Sign this message to log in
        </p>
        <p className="mt-1 text-xs text-[#8b99ae]">No transaction, no gas. Proves you own the wallet.</p>
      </div>
      <div className={`mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 ${show(step >= 4)}`}>
        <span className="flex items-center gap-2 text-sm">
          <span className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-[#6e8bff] to-[#2dd4a7] text-xs font-semibold text-[#0b1020]">M</span>
          Main book
        </span>
        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs text-[#b4c0d4]">Watch-only</span>
      </div>
      <ul className="mt-4 space-y-2">
        {VENUES.map((v, i) => {
          const on = step >= 5 + i
          return (
            <li key={v.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] px-3 py-2.5" data-testid="connect-venue" data-on={on}>
              <BrandMark id={v.id} className="size-7 rounded-lg" />
              <span className="flex-1 text-sm">{v.name}</span>
              <span className={`text-xs ${on ? "text-[#2dd4a7]" : "text-[#74829a]"}`}>{on ? "Active" : "Connect"}</span>
              <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-[#2dd4a7]" : "bg-white/15"}`} aria-hidden="true">
                <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---------- S3 Ask: thinking, tool cards one by one, the answer, then the approval and the receipt ----------

const TOOLS = ["Reading Hyperliquid positions", "Checking funding", "Checking your Permissions"]

export function AskFlow() {
  // 0 question, 1 thinking, 2-4 tools, 5 answer, 6 intent, 7 approving, 8 filled, 9 receipt
  const { ref, step } = useSteps(10, 1500)
  return (
    <div ref={ref} className="l-panel space-y-3 p-4 sm:p-5" data-testid="ask-flow" data-step={step} data-reveal>
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#1c2a44] px-4 py-2.5 text-sm">Is my ETH hedge still OK?</p>
      <div className="flex items-center gap-2 text-sm text-[#8b99ae]">
        <img src={mascot} alt="" className={`h-[18px] w-[30px] ${step === 1 ? "animate-pulse" : ""}`} />
        {step === 1 ? "Thinking…" : "Midbook"}
      </div>
      <ol className={`divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 ${show(step >= 2)}`}>
        {TOOLS.map((t, i) => (
          <li key={t} className={`flex items-center gap-2.5 px-3 py-2 text-sm ${show(step >= 2 + i)}`}>
            {step > 2 + i || step >= 5 ? <CircleCheck className="size-4 text-[#2dd4a7]" aria-hidden="true" /> : <LoaderCircle className="size-4 animate-spin text-[#8b99ae]" aria-hidden="true" />}
            {t}
          </li>
        ))}
      </ol>
      <p className={`text-sm leading-relaxed ${show(step >= 5)}`} data-testid="ask-answer">
        Your ETH short covers 0.40 ETH less than your spot, a 9% drift past your 2% line. Selling 0.10 ETH-PERP brings it back.
      </p>
      <div className={`space-y-2.5 rounded-xl border border-[#6e8bff]/30 bg-[#6e8bff]/[0.06] p-3.5 ${show(step >= 6)}`} data-testid="ask-intent">
        <p className="font-medium">Sell 0.10 ETH-PERP</p>
        <p className="flex items-center gap-2 text-xs text-[#b4c0d4]">
          <ShieldCheck className="size-3.5 text-[#2dd4a7]" aria-hidden="true" /> Permission: Hedge drift ≤ $500 per order, from Settings
        </p>
        <p className="flex items-center gap-2 text-xs text-[#b4c0d4]">
          <KeyRound className="size-3.5 text-[#6e8bff]" aria-hidden="true" /> New session key, single use, expires in 10 min
        </p>
        <div className="flex items-center gap-2 pt-1">
          <span className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${step >= 8 ? "bg-[#0e2a24] text-[#2dd4a7]" : "bg-[#e8eef6] text-[#0b1020]"} ${step === 7 ? "scale-95" : ""}`}>
            {step >= 8 ? "Filled on testnet" : step === 7 ? "Approving…" : "Approve"}
          </span>
          <span className="rounded-full bg-[#56b4e9]/12 px-2 py-0.5 text-[11px] text-[#56b4e9]">Testnet</span>
        </div>
      </div>
      <p className={`flex w-fit items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs ${show(step >= 9)}`} data-testid="ask-receipt">
        <BrandMark id="hedera" className="size-4" /> Receipt on Hedera · topic 0.0.11719294 <Check className="size-3.5 text-[#2dd4a7]" aria-hidden="true" />
      </p>
    </div>
  )
}

function Composer({ chips }: { chips: ReactNode }) {
  return (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0b1220] p-3">
      <div className="flex flex-wrap gap-1.5">{chips}</div>
      <div className="flex items-center gap-2 text-sm text-[#74829a]">
        <Paperclip className="size-4" aria-hidden="true" />
        <span className="flex-1">Ask about these…</span>
        <span className="grid size-8 place-items-center rounded-full bg-[#e8eef6] text-[#0b1020]">
          <ArrowUp className="size-4" aria-hidden="true" />
        </span>
      </div>
    </div>
  )
}

function Chip({ image, label }: { image?: string | null; label: string }) {
  return (
    <span className="flex max-w-[15rem] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pr-2.5 pl-1 text-xs">
      {image ? <img src={image} alt="" referrerPolicy="no-referrer" className="size-5 rounded-full object-cover" /> : <span className="size-5 rounded-full bg-white/10" />}
      <span className="truncate">{label}</span>
    </span>
  )
}

// ---------- S4 News: today's stories with their pictures, attached as chips ----------

export function LiveNews() {
  const [news, setNews] = useState<NewsItem[] | null>(null)
  useEffect(() => {
    let live = true
    void loadFeed().then((f) => live && setNews(f.news.filter((n) => n.image).slice(0, 3)))
    return () => {
      live = false
    }
  }, [])
  return (
    <div className="l-panel space-y-3 p-4 sm:p-5" data-testid="news-live" data-reveal>
      {news === null ? (
        <div className="h-64 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : news.length === 0 ? (
        <p className="text-sm text-[#8b99ae]">The news feeds are not answering right now.</p>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-3">
            {news.map((n) => (
              <li key={n.url}>
                <a href={n.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-white/10 bg-white/[0.02] hover:border-white/25" data-testid="news-live-card">
                  <img src={n.image!} alt="" referrerPolicy="no-referrer" className="aspect-[16/9] w-full object-cover" />
                  <span className="block p-3">
                    <span className="text-[11px] text-[#8b99ae]">
                      {n.sourceName} · {timeAgo(n.publishedAt)}
                    </span>
                    <span className="mt-1 line-clamp-3 block text-sm">{n.title}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <Composer chips={news.slice(0, 2).map((n) => <Chip key={n.url} image={n.image} label={n.title} />)} />
        </>
      )}
    </div>
  )
}

// ---------- S5 Signals: BTC from Hyperliquid, Polymarket odds, news, and the agent's estimate ----------

async function btcMarkets(signal: AbortSignal): Promise<TrendingMarket[]> {
  const res = await fetch("/api/polymarket/trending?underlyings=BTC", { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const body = (await res.json()) as { markets?: TrendingMarket[] }
  return body.markets ?? []
}

export function LiveSignals() {
  const [price, setPrice] = useState<number | null>(null)
  const [markets, setMarkets] = useState<TrendingMarket[] | null>(null)
  const [story, setStory] = useState<NewsItem | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fetchMid("BTC", ctl.signal).then(setPrice, () => {})
    btcMarkets(ctl.signal).then(setMarkets, () => !ctl.signal.aborted && setMarkets([]))
    void loadFeed().then((f) => !ctl.signal.aborted && setStory(f.news.find((n) => n.image && /bitcoin|btc/i.test(n.title)) ?? f.news.find((n) => n.image) ?? null))
    return () => ctl.abort()
  }, [])
  // The suggestion: a long BTC perp hedged with the leg that pays on a fall, $100 staked at the live odds.
  const hedge = price && markets ? hedgeMarkets(markets, "BTC", price, "long")[0] : undefined
  const outcome = hedge ? hedgingOutcome("long", hedge.condition) : null
  const odds = hedge && outcome ? hedge.market.outcomes.find((o) => o.name === outcome)?.price : undefined
  const pays = hedge && outcome ? paysOf(hedge.condition, outcome) : null
  const stake = 100
  return (
    <div className="l-panel space-y-4 p-4 sm:p-5" data-testid="signals-live" data-reveal>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#8b99ae]">BTC · Hyperliquid</p>
          <p className="font-figure text-3xl font-semibold" data-testid="signals-btc">
            {price ? formatUsd(price) : "—"}
          </p>
        </div>
        <BrandMark id="hyperliquid" className="size-8 rounded-lg" />
      </div>
      <ul className="space-y-1.5">
        {markets === null
          ? [0, 1, 2].map((i) => <li key={i} className="h-10 animate-pulse rounded-lg bg-white/[0.04]" />)
          : markets.slice(0, 4).map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-lg border border-white/[0.07] px-3 py-2 text-sm" data-testid="signals-market">
                {m.image ? <img src={m.image} alt="" referrerPolicy="no-referrer" className="size-7 rounded-md object-cover" /> : <BrandMark id="polymarket" className="size-7 rounded-md" />}
                <span className="line-clamp-1 flex-1">{m.question}</span>
                <span className="font-figure text-[#2dd4a7]">{Math.round((m.outcomes[0]?.price ?? 0) * 100)}%</span>
              </li>
            ))}
      </ul>
      {pays && odds && odds > 0 && (
        <div className="rounded-xl border border-[#2dd4a7]/30 bg-[#2dd4a7]/[0.06] p-3.5 text-sm" data-testid="signals-suggestion">
          <p className="flex items-center gap-2 font-medium">
            <img src={mascot} alt="" className="h-[14px] w-[24px]" /> Hedge a BTC long with {outcome} at {Math.round(odds * 100)}¢
          </p>
          <p className="mt-1 text-[#b4c0d4]">
            ${stake} on “{hedge!.market.question}” returns{" "}
            <span className="font-figure text-[#2dd4a7]">+{formatUsd(stake / odds - stake)}</span> if BTC ends {pays.direction} {formatUsd(pays.threshold)}.
          </p>
        </div>
      )}
      <Composer
        chips={
          <>
            {story && <Chip image={story.image} label={story.title} />}
            {hedge && <Chip image={hedge.market.image} label={hedge.market.question} />}
          </>
        }
      />
    </div>
  )
}
