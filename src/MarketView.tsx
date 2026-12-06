import { formatPrice, formatUsd } from "@/lib/hedge"
import type { HedgeMarket, PerpSide } from "@/lib/predictionHedge"
import { SIGNAL_UNDERLYINGS } from "@/lib/signals/types"

// The "Hedge in prediction market" market view: used by the app page and by the landing's hedge section.

export const signedUsd = (x: number) => `${x >= 0 ? "+" : "−"}${formatUsd(Math.abs(x))}`

// BTC first on the market view.
const COINS = ["BTC", ...SIGNAL_UNDERLYINGS.filter((u) => u !== "BTC")]

// The market view on top: pick a coin, a side and a question in three clicks, and read the answer in one line.
export function MarketView(props: {
  underlying: string
  price: number | null
  side: PerpSide
  locked: boolean
  markets: HedgeMarket[] | null
  chosen?: string
  payoff: { maxLoss: number; paid: number; pays: { direction: "above" | "below"; threshold: number } } | null
  outcome: string
  onUnderlying: (u: string) => void
  onSide: (s: PerpSide) => void
  onMarket: (id: string) => void
  // The coin tabs to offer (all by default).
  coins?: string[]
  oddsLabel?: string
}) {
  const { underlying, price, side, locked, markets, chosen, payoff, outcome } = props
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-raised bg-background/40 p-4" aria-label="Market view" data-testid="pm-view">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-1 rounded-full bg-panel/70 p-1" role="group" aria-label="Coin">
          {(props.coins ?? COINS).map((u) => (
            <button
              key={u}
              type="button"
              disabled={locked}
              aria-pressed={u === underlying}
              onClick={() => u !== underlying && props.onUnderlying(u)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors disabled:opacity-60 ${u === underlying ? "bg-raised text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              data-testid={`pm-coin-${u}`}
            >
              {u}
            </button>
          ))}
        </div>
        <p className="text-right" data-testid="pm-price">
          <span className="block text-xs text-muted-foreground">{underlying} perp · Hyperliquid</span>
          <span className="font-figure text-2xl font-semibold">{price ? formatPrice(price) : "—"}</span>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(["long", "short"] as const).map((s) => (
          <button
            key={s}
            type="button"
            disabled={locked}
            aria-pressed={side === s}
            onClick={() => props.onSide(s)}
            className={`rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60 ${
              side === s
                ? s === "long"
                  ? "border-status-healthy/60 bg-status-healthy-bg text-status-healthy"
                  : "border-status-drifting/60 bg-status-drifting-bg text-status-drifting"
                : "border-raised text-muted-foreground hover:text-foreground"
            }`}
            data-testid={`pm-${s}`}
          >
            <span className="block text-lg font-semibold">{s === "long" ? "Long" : "Short"}</span>
            <span className="block text-xs">{s === "long" ? `Up if ${underlying} rises` : `Up if ${underlying} falls`}</span>
          </button>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{props.oddsLabel ?? "Related questions on Polymarket, live odds"}</p>
        {markets === null ? (
          <p className="text-sm text-muted-foreground">Loading odds…</p>
        ) : markets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No {underlying} question with a price threshold right now.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {markets.slice(0, 4).map((h) => {
              const yes = h.market.outcomes.find((o) => o.name === "Yes")?.price ?? h.market.outcomes[0]?.price ?? 0
              return (
                <button
                  key={h.market.id}
                  type="button"
                  aria-pressed={h.market.id === chosen}
                  onClick={() => props.onMarket(h.market.id)}
                  className={`min-w-0 space-y-2 rounded-xl border p-3 text-left text-sm transition-colors ${h.market.id === chosen ? "border-accent/60 bg-accent/10" : "border-raised hover:border-accent/40"}`}
                  data-testid="pm-odds"
                >
                  <span className="line-clamp-2 block">{h.market.question}</span>
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(yes * 100)}%` }} />
                    </span>
                    <span className="font-figure text-xs">Yes {Number((yes * 100).toFixed(1))}¢</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
      {payoff && (
        <p className="rounded-xl bg-panel/70 px-3 py-2.5 text-sm" data-testid="pm-answer">
          {side === "long" ? "Long" : "Short"} {underlying} plus {outcome.toUpperCase()}. The hedge pays if {underlying} ends {payoff.pays.direction}{" "}
          <span className="font-figure font-medium">{formatPrice(payoff.pays.threshold)}</span>, leaving you{" "}
          <span className="font-figure font-medium">{signedUsd(payoff.paid)}</span> there. Worst case in range:{" "}
          <span className="font-figure font-medium">{signedUsd(payoff.maxLoss)}</span>.
        </p>
      )}
    </section>
  )
}

