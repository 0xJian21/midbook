import { lazy, Suspense, useEffect, useState } from "react"
import { Popover } from "radix-ui"
import { ArrowDownRight, ArrowUpRight, Check, Info, Plus, X } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { TokenIcon } from "@/TokenIcon"
import { formatPrice } from "@/lib/hedge"
import { fetchMid } from "@/lib/hyperliquid"
import { hedgeMarkets, hedgingOutcome, paysOf, type HedgeMarket, type PerpSide } from "@/lib/predictionHedge"
import type { PayoffPoint } from "@/lib/signals/payoff"
import type { TrendingMarket, TrendingReply } from "@/lib/signals/types"

// recharts is the heaviest part of the landing bundle and only this chart uses it, so it loads after first paint.
const PayoffChart = lazy(() => import("@/PayoffChart").then((m) => ({ default: m.PayoffChart })))

// The landing's hedge builder (v5): pick a coin and a side, add one or more prediction markets, and read the
// result in three lines. Live Hyperliquid price and Polymarket odds; the button hands both legs to the app.

const COINS = ["BTC", "ETH", "SOL", "HYPE"] as const
type Leg = { id: string; outcome: string; stake: number }

async function fetchMarkets(coin: string, signal: AbortSignal): Promise<TrendingMarket[]> {
  const res = await fetch(`/api/polymarket/trending?underlyings=${coin}`, { signal })
  const body = (await res.json()) as TrendingReply
  return res.ok && body.ok && Array.isArray(body.markets) ? body.markets : []
}

const whole = (x: number) => `$${Math.round(Math.abs(x)).toLocaleString("en-US")}`
const signedWhole = (x: number) => `${x >= 0 ? "+" : "−"}${whole(x)}`
const short = (x: number) => (x >= 1000 ? `$${Number((x / 1000).toFixed(1))}k` : whole(x))

// One prediction leg's P&L at a price: the stake buys stake/price shares that pay $1 each when the outcome wins.
function legPnl(hm: HedgeMarket, leg: Leg, at: number): number {
  const p = hm.market.outcomes.find((o) => o.name === leg.outcome)?.price ?? 0
  if (!(p > 0)) return 0
  const pays = paysOf(hm.condition, leg.outcome)
  const won = pays.direction === "above" ? at > pays.threshold : at < pays.threshold
  return won ? leg.stake / p - leg.stake : -leg.stake
}

export function HedgeBuilder() {
  const [coin, setCoin] = useState<string>("BTC")
  const [side, setSide] = useState<PerpSide>("short")
  const [size, setSize] = useState(100)
  const [price, setPrice] = useState<{ coin: string; value: number | null } | null>(null)
  const [markets, setMarkets] = useState<{ coin: string; value: TrendingMarket[] } | null>(null)
  const [legs, setLegs] = useState<Leg[] | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    fetchMid(coin, ctl.signal).then(
      (value) => setPrice({ coin, value }),
      () => !ctl.signal.aborted && setPrice({ coin, value: null }),
    )
    fetchMarkets(coin, ctl.signal).then(
      (value) => setMarkets({ coin, value }),
      () => !ctl.signal.aborted && setMarkets({ coin, value: [] }),
    )
    return () => ctl.abort()
  }, [coin])

  const mark = price?.coin === coin ? price.value : null
  const usable = markets?.coin === coin && mark ? hedgeMarkets(markets.value, coin, mark, side).slice(0, 4) : null
  // Start with the first market on the leg that pays when the perp loses; afterwards it is your pick.
  const chosen: Leg[] = legs ?? (usable?.[0] ? [{ id: usable[0].market.id, outcome: hedgingOutcome(side, usable[0].condition), stake: 5 }] : [])
  const picked = chosen.flatMap((l) => {
    const hm = usable?.find((h) => h.market.id === l.id)
    return hm ? [{ hm, leg: l }] : []
  })

  const pick = (c: string) => {
    setCoin(c)
    setLegs(null)
  }
  const toggleMarket = (hm: HedgeMarket) =>
    setLegs(chosen.some((l) => l.id === hm.market.id) ? chosen.filter((l) => l.id !== hm.market.id) : [...chosen, { id: hm.market.id, outcome: hedgingOutcome(side, hm.condition), stake: 5 }])
  const setLeg = (id: string, patch: Partial<Leg>) => setLegs(chosen.map((l) => (l.id === id ? { ...l, ...patch } : l)))

  const dir = side === "short" ? -1 : 1
  const coins = mark ? size / mark : 0
  const perpAt = (x: number) => (mark ? dir * coins * (x - mark) : 0)
  const predAt = (x: number) => picked.reduce((sum, { hm, leg }) => sum + legPnl(hm, leg, x), 0)
  const points: PayoffPoint[] = mark
    ? Array.from({ length: 81 }, (_, i) => {
        const x = mark * (0.7 + (i * 0.6) / 80)
        const perp = perpAt(x)
        const prediction = predAt(x)
        return { price: Math.round(x * 100) / 100, perp, prediction, combined: perp + prediction }
      })
    : []

  // The three lines: what you place, what it pays either side of the first threshold, and whether it hedges.
  const first = picked[0]
  const pays = first ? paysOf(first.hm.condition, first.leg.outcome) : null
  const t = pays?.threshold ?? 0
  const inside = pays ? (pays.direction === "below" ? t * 0.995 : t * 1.005) : 0
  const outside = pays ? (pays.direction === "below" ? Math.max(t * 1.005, mark ?? 0) : Math.min(t * 0.995, mark ?? Infinity)) : 0
  const atInside = perpAt(inside) + predAt(inside)
  const atOutside = perpAt(outside) + predAt(outside)
  // A leg hedges the perp when it pays on the move the perp loses on.
  const hedges = pays ? (pays.direction === "below") === (side === "long") : false
  const stakeTotal = picked.reduce((s, p) => s + p.leg.stake, 0)
  const ask = `Hedge a ${coin} ${side} perp, ${whole(size)}, with ${picked.map((p) => `${whole(p.leg.stake)} ${p.leg.outcome} on "${p.hm.market.question}"`).join(" and ") || "a Polymarket market"}.`

  return (
    <div className="space-y-4" data-testid="hedge-builder">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-full bg-white/[0.04] p-1" role="group" aria-label="Coin">
          {COINS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === coin}
              onClick={() => c !== coin && pick(c)}
              className={`flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-sm font-medium transition-colors ${c === coin ? "bg-white/[0.1] text-white" : "text-[#8b99ae] hover:text-white"}`}
              data-testid={`hb-coin-${c}`}
            >
              <TokenIcon coin={c} className="size-6" /> {c}
            </button>
          ))}
        </div>
        <div className="flex gap-1 rounded-full bg-white/[0.04] p-1" role="group" aria-label="Side">
          {(["long", "short"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => {
                setSide(s)
                setLegs(null)
              }}
              className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold transition-colors ${
                side === s ? "bg-[#18253A] text-[#E8EEF6] ring-1 ring-[#6E8BFF]" : "text-[#8B99AE] hover:text-white"
              }`}
              data-testid={`hb-${s}`}
            >
              <span className={`size-[3px] rounded-full ${s === "long" ? "bg-[#B4C0D4]" : "bg-[#5E6E88]"}`} aria-hidden="true" />
              {s === "long" ? <ArrowUpRight className="size-4" aria-hidden="true" /> : <ArrowDownRight className="size-4" aria-hidden="true" />}
              {s === "long" ? "Long" : "Short"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-[#8b99ae]">
          Size
          <span className="flex items-center rounded-full border border-white/10 px-3 py-1 text-white">
            $
            <input
              type="number"
              min={10}
              max={500}
              value={size}
              onChange={(e) => setSize(Math.max(0, Math.min(500, Number(e.target.value) || 0)))}
              className="w-14 bg-transparent font-figure outline-none"
              aria-label="Perp size in dollars"
              data-testid="hb-size"
            />
          </span>
        </label>
        <p className="ml-auto text-right" data-testid="hb-price">
          <span className="block text-[11px] text-[#8b99ae]">{coin} · Hyperliquid</span>
          <span className="font-figure text-xl font-semibold">{mark ? formatPrice(mark) : "—"}</span>
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-2">
          <p className="text-xs text-[#8b99ae]">Prediction markets on Polymarket · add one or more</p>
          {usable === null ? (
            [0, 1, 2].map((i) => <div key={i} className="h-[60px] animate-pulse rounded-xl bg-white/[0.04]" />)
          ) : usable.length === 0 ? (
            <p className="rounded-xl border border-white/10 p-3 text-sm text-[#8b99ae]">No {coin} market with a price line right now. Try BTC.</p>
          ) : (
            <ul className="space-y-2" data-testid="hb-markets">
              {usable.map((hm) => {
                const leg = chosen.find((l) => l.id === hm.market.id)
                return (
                  <li key={hm.market.id} className={`rounded-xl border p-2.5 transition-colors ${leg ? "border-[#6e8bff]/70 bg-[#6e8bff]/[0.07]" : "border-white/10"}`} data-testid="hb-market">
                    <div className="flex items-center gap-2.5">
                      {hm.market.image ? (
                        <img src={hm.market.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-9 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <BrandMark id="polymarket" className="size-9 rounded-lg" />
                      )}
                      <p className="line-clamp-2 min-w-0 flex-1 text-sm">{hm.market.question}</p>
                      <button
                        type="button"
                        onClick={() => toggleMarket(hm)}
                        aria-pressed={!!leg}
                        aria-label={leg ? `Remove: ${hm.market.question}` : `Add: ${hm.market.question}`}
                        className={`grid size-7 shrink-0 place-items-center rounded-full ${leg ? "bg-[#e8eef6] text-[#0B0F14]" : "bg-white/[0.08] text-[#b4c0d4] hover:text-white"}`}
                        data-testid="hb-market-toggle"
                      >
                        {leg ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
                      </button>
                    </div>
                    {leg && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 pl-[46px] text-xs">
                        {hm.market.outcomes.map((o) => (
                          <button
                            key={o.name}
                            type="button"
                            aria-pressed={leg.outcome === o.name}
                            onClick={() => setLeg(hm.market.id, { outcome: o.name })}
                            className={`rounded-full px-2.5 py-1 font-figure ${leg.outcome === o.name ? "bg-[#6E8BFF]/15 text-[#E8EEF6] ring-1 ring-[#6E8BFF]/50" : "bg-white/[0.05] text-[#8b99ae]"}`}
                          >
                            {o.name.toUpperCase()} {Math.round(o.price * 100)}¢
                          </button>
                        ))}
                        <span className="ml-auto flex items-center gap-1 text-[#8b99ae]">
                          Stake $
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={leg.stake}
                            onChange={(e) => setLeg(hm.market.id, { stake: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                            className="w-10 rounded bg-white/[0.06] px-1 py-0.5 font-figure text-white outline-none"
                            aria-label="Stake in dollars"
                          />
                        </span>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          {mark && points.length > 0 && (
            <Suspense fallback={<div style={{ height: 190 }} />}>
              <PayoffChart points={points} threshold={t || mark} entry={mark} height={190} />
            </Suspense>
          )}
          <div className="space-y-1 text-sm" data-testid="hb-summary">
            <p>
              {side === "short" ? "Short" : "Long"} {coins.toFixed(4)} {coin} perp (~{whole(size)})
              {picked.map((p) => ` + ${whole(p.leg.stake)} ${p.leg.outcome.toUpperCase()} on ${coin} ${paysOf(p.hm.condition, p.leg.outcome).direction === "below" ? "<" : ">"} ${short(paysOf(p.hm.condition, p.leg.outcome).threshold)}`).join("")}.
            </p>
            {pays && (
              <p className="font-figure text-[13px]">
                {pays.direction === "below" ? "Below" : "Above"} {short(t)}: <span className="text-[#E8EEF6]">{signedWhole(atInside)}</span>.{" "}
                {pays.direction === "below" ? "Above" : "Below"}: <span className="text-[#E8EEF6]">{signedWhole(atOutside)}</span>.
              </p>
            )}
            {pays && (
              <p className="flex items-start gap-1.5 text-[#8b99ae]">
                {hedges
                  ? `The prediction leg pays when the ${side} loses: ${whole(stakeTotal)} at risk to cap the downside.`
                  : `Note: this ${first!.leg.outcome.toUpperCase()} leg adds to the ${side}, it doesn't hedge it.`}
                <Popover.Root>
                  <Popover.Trigger className="mt-0.5 shrink-0 rounded-full text-[#8b99ae] outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-[#6e8bff]" aria-label="How the payoff is worked out" data-testid="hb-info">
                    <Info className="size-3.5" aria-hidden="true" />
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content sideOffset={6} className="z-50 max-w-[280px] rounded-xl border border-white/15 bg-[#111B2B] p-3 text-xs leading-relaxed text-[#b4c0d4] shadow-2xl">
                      Polymarket settles on its own rules: some markets pay on a touch, not the close. The chart assumes the price at expiry.
                      <Popover.Close className="absolute top-1.5 right-1.5 text-[#8b99ae] hover:text-white" aria-label="Close">
                        <X className="size-3.5" aria-hidden="true" />
                      </Popover.Close>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-4">
        <a href={`/app?ask=${encodeURIComponent(ask)}`} className="rounded-full bg-[#e8eef6] px-5 py-2.5 text-sm font-medium text-[#0B0F14] hover:bg-white" data-testid="hb-cta">
          Do it in Midbook
        </a>
        <span className="flex items-center gap-1.5 text-xs text-[#8b99ae]">
          <BrandMark id="hyperliquid" className="size-4 rounded" /> Perp leg: one approval, Hyperliquid testnet
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[#8b99ae]">
          <BrandMark id="polymarket" className="size-4 rounded" /> Prediction leg: manual for now, in-app soon
        </span>
      </div>
    </div>
  )
}
