import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import { ArrowUp, Check, CircleCheck, ExternalLink, Eye, KeyRound, LoaderCircle, MousePointer2, Paperclip, Plus, ShieldCheck, Wallet } from "lucide-react"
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
      // oxlint-disable-next-line react/set-state-in-effect -- reduced motion: show the last step, no cycling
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
      className="pointer-events-none absolute z-20 size-5 fill-white text-[#0B0F14] drop-shadow transition-all duration-300 ease-out"
      style={{ left: at.x, top: at.y }}
      aria-hidden="true"
    />
  )
}

// ---------- S2 Connect: Sign in, the login modal, a wallet signs, then your wallets appear and venues turn Active ----------

const VENUES = [
  { id: "hyperliquid", name: "Hyperliquid" },
  { id: "polymarket", name: "Polymarket" },
  { id: "uniswap", name: "Uniswap" },
  { id: "ens", name: "ENS" },
]

const BOOK = [
  { name: "Main book", address: "0x6e25…9200", badge: "Signed in" },
  { name: "LP book", address: "0x3254…0cab", badge: "Watch-only" },
]

// The cursor points at the element it clicks: its centre is measured from the DOM on every step, at any width.
function usePointAt(panel: RefObject<HTMLDivElement | null>, target: string) {
  const [at, setAt] = useState<{ x: string; y: string }>({ x: "70%", y: "85%" })
  useLayoutEffect(() => {
    const place = () => {
      const box = panel.current
      const el = box?.querySelector<HTMLElement>(`[data-aim="${target}"]`)
      if (!box || !el) return
      const p = box.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      setAt({ x: `${r.left - p.left + r.width / 2 - 3}px`, y: `${r.top - p.top + r.height / 2 - 3}px` })
    }
    place()
    // Elements that grow in (the wallets) move the toggles: aim again once they settle.
    const t = setTimeout(place, 320)
    window.addEventListener("resize", place)
    return () => {
      clearTimeout(t)
      window.removeEventListener("resize", place)
    }
  }, [panel, target])
  return at
}

export function ConnectFlow() {
  // 0 idle, 1 click Sign in, 2 login modal, 3 click a wallet, 4 the wallet signs, 5 signed in, your wallets appear, 6..10 venues on
  const { ref, step } = useSteps(11, 650)
  const signedIn = step >= 5
  const target = step <= 1 ? "signin" : step <= 3 ? "wallet" : step === 4 ? "sign" : step === 5 ? "book" : `venue-${step - 6}`
  const at = usePointAt(ref, target)
  const pressed = (s: number) => (step === s ? "scale-95" : "")
  return (
    <div ref={ref} className="l-panel relative overflow-hidden p-5 sm:p-6" data-testid="connect-flow" data-step={step} data-reveal>
      <Cursor at={at} />
      <div className="flex items-center gap-3">
        <button
          type="button"
          tabIndex={-1}
          data-aim="signin"
          className={`rounded-full px-4 py-2 text-sm font-medium transition-all duration-150 ${signedIn ? "bg-[#6E8BFF]/15 text-[#E8EEF6]" : "bg-[#e8eef6] text-[#0B0F14]"} ${pressed(1)}`}
        >
          {signedIn ? (
            <span className="flex items-center gap-1.5">
              <Check className="size-4" aria-hidden="true" /> Signed in
            </span>
          ) : (
            "Sign in"
          )}
        </button>
        <span className="text-xs text-[#8b99ae]">{signedIn ? "Your wallets, read-only" : "Email or wallet, no gas"}</span>
      </div>

      {/* The login modal, over the panel while you sign in. */}
      <div
        className={`absolute inset-0 z-10 grid place-items-center bg-[#0B0F14]/70 p-5 backdrop-blur-[2px] transition-opacity duration-200 ${step >= 2 && step <= 4 ? "opacity-100" : "pointer-events-none opacity-0"}`}
        aria-hidden={step < 2 || step > 4}
        data-testid="connect-login"
      >
        <div className="w-full max-w-[320px] rounded-2xl border border-white/15 bg-[#111B2B] p-4 shadow-2xl">
          {step === 4 ? (
            <div data-aim="sign" className="space-y-2 py-2 text-center">
              <LoaderCircle className="mx-auto size-6 animate-spin text-[#6e8bff]" aria-hidden="true" />
              <p className="text-sm font-medium">Sign the message in your wallet</p>
              <p className="text-xs text-[#8b99ae]">No transaction, no gas. It proves you own the wallet.</p>
            </div>
          ) : (
            <>
              <p className="text-center text-sm font-medium">Log in or sign up</p>
              <p className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs text-[#8B99AE]">your@email.com</p>
              <p className="my-2 text-center text-[11px] text-[#8B99AE]">or</p>
              <span data-aim="wallet" className={`flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm transition-transform duration-150 ${pressed(3)}`}>
                <Wallet className="size-4 text-[#6e8bff]" aria-hidden="true" /> Continue with a wallet
              </span>
            </>
          )}
        </div>
      </div>

      {/* Your wallets appear only once you are signed in. */}
      <div className={`grid transition-[grid-template-rows] duration-300 ${signedIn ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`} data-testid="connect-book" data-open={signedIn} aria-hidden={!signedIn}>
        <ul className="min-h-0 space-y-2 overflow-hidden">
          {BOOK.map((w, i) => (
            <li key={w.name} data-aim={i === 0 ? "book" : undefined} className={`flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 first:mt-4 ${show(signedIn)}`}>
              <span className="flex items-center gap-2 text-sm">
                <span className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-[#6e8bff] to-[#56B4E9] text-xs font-semibold text-[#0B0F14]">{w.name[0]}</span>
                <span>
                  {w.name}
                  <span className="l-mono block text-[11px] text-[#8B99AE]">{w.address}</span>
                </span>
              </span>
              {w.badge === "Signed in" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#6E8BFF]/15 px-2 py-0.5 text-xs text-[#6E8BFF]">
                  <KeyRound className="size-3" aria-hidden="true" /> Signed in
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#18253A] px-2 py-0.5 text-xs text-[#8B99AE]">
                  <Eye className="size-3" aria-hidden="true" /> Watch-only
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <ul className="mt-4 space-y-2">
        {VENUES.map((v, i) => {
          const on = step >= 6 + i
          return (
            <li key={v.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] px-3 py-2.5" data-testid="connect-venue" data-on={on}>
              <BrandMark id={v.id} className="size-7 rounded-lg" />
              <span className="flex-1 text-sm">{v.name}</span>
              <span className={`text-xs ${on ? "text-[#E8EEF6]" : "text-[#8B99AE]"}`}>{on ? "Active" : "Connect"}</span>
              <span data-aim={`venue-${i}`} className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-[#6E8BFF]" : "bg-white/15"}`} aria-hidden="true">
                <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---------- S3 Ask: thinking, tool cards one by one, the answer, then the approval and the audit record ----------

const TOOLS = ["Reading Hyperliquid positions", "Checking funding", "Checking your Permissions"]

export function AskFlow() {
  // 0 question, 1 thinking, 2-4 tools, 5 answer, 6 intent, 7 approving, 8 filled, 9 audit record
  const { ref, step } = useSteps(10, 1000)
  return (
    <div ref={ref} className="l-panel space-y-3 p-4 sm:p-5" data-testid="ask-flow" data-step={step} data-reveal>
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#18253A] px-4 py-2.5 text-sm">Is my ETH hedge still OK?</p>
      <div className="flex items-center gap-2 text-sm text-[#8b99ae]">
        <img src={mascot} alt="" className={`h-[18px] w-[30px] ${step === 1 ? "animate-pulse" : ""}`} />
        {step === 1 ? "Thinking…" : "Midbook"}
      </div>
      <ol className={`divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 ${show(step >= 2)}`}>
        {TOOLS.map((t, i) => (
          <li key={t} className={`flex items-center gap-2.5 px-3 py-2 text-sm ${show(step >= 2 + i)}`}>
            {step > 2 + i || step >= 5 ? <CircleCheck className="size-4 text-[#6E8BFF]" aria-hidden="true" /> : <LoaderCircle className="size-4 animate-spin text-[#8b99ae]" aria-hidden="true" />}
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
          <ShieldCheck className="size-3.5 text-[#6E8BFF]" aria-hidden="true" /> Permission: Hedge drift ≤ $500 per order, from Settings
        </p>
        <p className="flex items-center gap-2 text-xs text-[#b4c0d4]">
          <KeyRound className="size-3.5 text-[#6e8bff]" aria-hidden="true" /> New session key, single use, expires in 10 min
        </p>
        <div className="flex items-center gap-2 pt-1">
          <span className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${step >= 8 ? "bg-[#6E8BFF]/15 text-[#E8EEF6]" : "bg-[#e8eef6] text-[#0B0F14]"} ${step === 7 ? "scale-95" : ""}`}>
            {step >= 8 ? "Filled on testnet" : step === 7 ? "Approving…" : "Approve"}
          </span>
          <span className="rounded-full bg-[#56b4e9]/12 px-2 py-0.5 text-[11px] text-[#56b4e9]">Testnet</span>
        </div>
      </div>
      <p className={`flex w-fit items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs ${show(step >= 9)}`} data-testid="ask-audit">
        Recorded in the audit log <Check className="size-3.5 text-[#6E8BFF]" aria-hidden="true" />
      </p>
    </div>
  )
}

function Composer({ chips }: { chips: ReactNode }) {
  return (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-[#111B2B] p-3">
      <div className="flex flex-wrap gap-1.5">{chips}</div>
      <div className="flex items-center gap-2 text-sm text-[#8B99AE]">
        <Paperclip className="size-4" aria-hidden="true" />
        <span className="flex-1">Ask about these…</span>
        <span className="grid size-8 place-items-center rounded-full bg-[#e8eef6] text-[#0B0F14]">
          <ArrowUp className="size-4" aria-hidden="true" />
        </span>
      </div>
    </div>
  )
}

function Chip({ image, label }: { image?: string | null; label: string }) {
  return (
    <span className="flex max-w-[15rem] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pr-2.5 pl-1 text-xs">
      {image ? <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-5 rounded-full object-cover" /> : <span className="size-5 rounded-full bg-white/10" />}
      <span className="truncate">{label}</span>
    </span>
  )
}

// ---------- S4 News: today's stories with their pictures, attached as chips ----------

export function LiveNews() {
  const [news, setNews] = useState<NewsItem[] | null>(null)
  // The stories attached to the message below: a click on a card adds it, a second click takes it off.
  const [picked, setPicked] = useState<string[] | null>(null)
  useEffect(() => {
    let live = true
    void loadFeed().then((f) => live && setNews(f.news.filter((n) => n.image).slice(0, 3)))
    return () => {
      live = false
    }
  }, [])
  const on = picked ?? news?.slice(0, 2).map((n) => n.url) ?? []
  const toggle = (url: string) => setPicked(on.includes(url) ? on.filter((u) => u !== url) : [...on, url])
  return (
    <div className="l-panel space-y-3 p-4 sm:p-5" data-testid="news-live" data-reveal>
      {news === null ? (
        <div className="h-64 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : news.length === 0 ? (
        <p className="text-sm text-[#8b99ae]">The news feeds are not answering right now.</p>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-3">
            {news.map((n) => {
              const attached = on.includes(n.url)
              return (
                <li key={n.url} className={`relative overflow-hidden rounded-xl border bg-white/[0.02] transition-colors ${attached ? "border-[#6e8bff]/70" : "border-white/10 hover:border-white/25"}`} data-testid="news-live-card">
                  <button type="button" onClick={() => toggle(n.url)} aria-pressed={attached} className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-[#6e8bff]">
                    <img src={n.image!} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[16/9] w-full object-cover" />
                    <span className="block p-3 pr-9">
                      <span className="text-[11px] text-[#8b99ae]">
                        {n.sourceName} · {timeAgo(n.publishedAt)}
                      </span>
                      <span className="mt-1 line-clamp-3 block text-sm">{n.title}</span>
                      <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${attached ? "bg-[#e8eef6] text-[#0B0F14]" : "bg-white/[0.06] text-[#b4c0d4]"}`}>
                        {attached ? <Check className="size-3" aria-hidden="true" /> : <Plus className="size-3" aria-hidden="true" />}
                        {attached ? "Added" : "Add to chat"}
                      </span>
                    </span>
                  </button>
                  <a
                    href={n.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open the story: ${n.title}`}
                    title="Open the story"
                    className="absolute right-2 bottom-2 grid size-7 place-items-center rounded-full bg-[#111B2B]/80 text-[#b4c0d4] outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-[#6e8bff]"
                    data-testid="news-live-source"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                </li>
              )
            })}
          </ul>
          <Composer chips={news.filter((n) => on.includes(n.url)).map((n) => <Chip key={n.url} image={n.image} label={n.title} />)} />
        </>
      )}
    </div>
  )
}

const whole = (x: number) => `$${Math.round(x).toLocaleString("en-US")}`

// $1,000 of BTC, half of it shorted on the perp, $40 on the dip leg: what each piece does if BTC ends at the threshold.
function dollarHedge(price: number, threshold: number, odds: number) {
  const held = 1000
  const coins = held / price
  const drop = (price - threshold) / price
  const loss = held * drop
  const perpCoins = coins / 2
  const perpPays = perpCoins * (price - threshold)
  const stake = 40
  const yesPays = stake / odds - stake
  return { held, coins, threshold, dropPct: drop * 100, loss, perpCoins, perpPays, stake, yesPays, net: perpPays + yesPays - loss }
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
  // The hedge, in dollars: $1,000 of BTC held, a dip market below the price, a perp short on half the position and
  // $40 on the leg that pays on the dip, both at the live price and odds.
  const hedge = price && markets ? hedgeMarkets(markets, "BTC", price, "long").find((h) => paysOf(h.condition, hedgingOutcome("long", h.condition)).direction === "below" && h.condition.threshold < price) : undefined
  const outcome = hedge ? hedgingOutcome("long", hedge.condition) : null
  const odds = hedge && outcome ? hedge.market.outcomes.find((o) => o.name === outcome)?.price : undefined
  const plan = hedge && price && odds && odds > 0 ? dollarHedge(price, hedge.condition.threshold, odds) : null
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
                {m.image ? <img src={m.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-7 rounded-md object-cover" /> : <BrandMark id="polymarket" className="size-7 rounded-md" />}
                <span className="line-clamp-1 flex-1">{m.question}</span>
                <span className="font-figure text-[#E8EEF6]">{Math.round((m.outcomes[0]?.price ?? 0) * 100)}%</span>
              </li>
            ))}
      </ul>
      {plan && hedge && outcome && (
        <div className="space-y-2 rounded-xl border border-[#6E8BFF]/30 bg-[#6E8BFF]/[0.06] p-3.5 text-sm" data-testid="signals-suggestion">
          <p className="flex items-center gap-2 font-medium">
            <img src={mascot} alt="" className="h-[14px] w-[24px]" /> The hedge, in dollars
          </p>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-[#b4c0d4]">
            <dt>You hold {plan.coins.toFixed(4)} BTC</dt>
            <dd className="font-figure text-right text-[#e8eef6]">{formatUsd(plan.held)}</dd>
            <dt>
              BTC drops {plan.dropPct.toFixed(1)}% to {whole(plan.threshold)}: you lose
            </dt>
            <dd className="font-figure text-right text-[#E8EEF6]">−{formatUsd(plan.loss)}</dd>
            <dt>Short {plan.perpCoins.toFixed(4)} BTC perp on Hyperliquid pays</dt>
            <dd className="font-figure border-r-2 border-[#6E8BFF] pr-2 text-right text-[#E8EEF6]">+{formatUsd(plan.perpPays)}</dd>
            <dt>
              {whole(plan.stake)} {outcome.toUpperCase()} at {Math.round(odds! * 100)}¢ on “dip to {whole(plan.threshold)}” pays
            </dt>
            <dd className="font-figure border-r-2 border-[#6E8BFF] pr-2 text-right text-[#E8EEF6]">+{formatUsd(plan.yesPays)}</dd>
            <dt className="border-t border-white/10 pt-1 font-medium text-[#e8eef6]">Net at {whole(plan.threshold)}</dt>
            <dd className="font-figure border-t border-white/10 pt-1 text-right font-medium text-[#e8eef6]" data-testid="signals-net">
              {plan.net >= 0 ? "+" : "−"}
              {formatUsd(Math.abs(plan.net))}
            </dd>
          </dl>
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
