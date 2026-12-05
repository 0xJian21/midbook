import { useState } from "react"
import { MarketView } from "@/MarketView"
import { PayoffChart } from "@/PayoffChart"
import { defaultStake, hedgeMarkets, hedgingOutcome, payoffOf, paysOf, type PerpSide } from "@/lib/predictionHedge"
import type { TrendingMarket } from "@/lib/signals/types"

// The landing's "Hedge in prediction market" section: the app page's market view and payoff chart on fixed
// example data. Nothing is fetched and nothing can be approved here.
const ENTRY = 90_000
const market = (id: string, question: string, yes: number): TrendingMarket => ({
  id,
  question,
  slug: `example-${id}`,
  url: "https://polymarket.com/",
  outcomes: [
    { name: "Yes", price: yes },
    { name: "No", price: Number((1 - yes).toFixed(2)) },
  ],
  volume24h: 0,
  endDate: "2026-12-31T17:00:00.000Z",
  underlying: "BTC",
})
const MARKETS = [
  market("a", "Will Bitcoin dip to $80,000 by December 31?", 0.32),
  market("b", "Will Bitcoin reach $100,000 in December?", 0.21),
  market("c", "Will Bitcoin dip to $75,000 by December 31?", 0.18),
  market("d", "Will Bitcoin reach $110,000 in December?", 0.07),
]

export function HedgeDemo() {
  const [side, setSide] = useState<PerpSide>("short")
  const [chosen, setChosen] = useState("a")
  const usable = hedgeMarkets(MARKETS, "BTC", ENTRY, side)
  const hm = usable.find((h) => h.market.id === chosen) ?? usable[0]
  const base = { underlying: "BTC", side, notionalUsd: 400, entry: ENTRY, szDecimals: 5 }
  const outcome = hm ? hedgingOutcome(side, hm.condition) : "Yes"
  const payoff = hm ? payoffOf({ ...base, outcome, stakeUsd: defaultStake(base) }, hm) : null
  return (
    <div className="l-panel space-y-4 p-4 sm:p-6" data-testid="hedge-mock" data-reveal>
      <MarketView
        underlying="BTC"
        price={ENTRY}
        side={side}
        locked={false}
        coins={["BTC"]}
        oddsLabel="Related questions on Polymarket (example odds)"
        markets={usable}
        chosen={hm?.market.id}
        payoff={payoff && hm ? { maxLoss: payoff.summary.maxLossInRange, paid: payoff.summary.atThreshold.paid, pays: paysOf(hm.condition, outcome) } : null}
        outcome={outcome}
        onUnderlying={() => {}}
        onSide={setSide}
        onMarket={setChosen}
      />
      {payoff && hm && <PayoffChart points={payoff.points} threshold={hm.condition.threshold} entry={ENTRY} height={150} />}
      <p className="flex flex-wrap items-center gap-2 text-sm text-[#8b99ae]">
        <span className="rounded-full bg-[#0e2a24] px-2 py-0.5 text-xs text-[#2dd4a7]">Testnet</span>
        perp leg, after your single-use approval
        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs">Preview</span>
        Polymarket leg · example odds
      </p>
    </div>
  )
}
