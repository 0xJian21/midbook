import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { ExternalLink, Lock } from "lucide-react"
import { ExecutePanel } from "@/ExecutePanel"
import { PayoffChart } from "@/PayoffChart"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { approvalLost, approvalRecorded, getPosted, postDraftEvent, subscribePosted } from "@/lib/audit/postEvent"
import { targetLabel } from "@/lib/chatAgent"
import type { Session } from "@/lib/chatStore"
import { decideAndEmit, ruleLine, type Draft } from "@/lib/draft"
import type { ExecuteResult } from "@/lib/execute"
import { fetchExecutionPreview, type ExecutionPreview } from "@/lib/executionPreview"
import { pct, size as formatSize } from "@/lib/format"
import { formatPrice, formatUsd, type HedgeGroup } from "@/lib/hedge"
import { fetchMid } from "@/lib/hyperliquid"
import {
  DEFAULT_PERP_USD,
  LONG_NOT_EXECUTABLE,
  MAX_STAKE_USD,
  clampStake,
  coverStake,
  defaultStake,
  explainHedge,
  hedgeMarkets,
  hedgingOutcome,
  payoffOf,
  paysOf,
  perpIntent,
  perpLegOf,
  polymarketIntent,
  type HedgeForm,
  type HedgeMarket,
  type PerpSide,
} from "@/lib/predictionHedge"
import { SIGNAL_UNDERLYINGS, isSignalUnderlying, type TrendingMarket, type TrendingReply } from "@/lib/signals/types"

const POLYMARKET_URL = /^https:\/\/polymarket\.com\//
const ONLY_HL = "Only the Hyperliquid perp leg executes, on Hyperliquid testnet. The Polymarket leg is a preview: Midbook never places Polymarket orders."

type Load<T> = { status: "loading" } | { status: "error" } | { status: "ok"; value: T }
// A load result for one underlying: anything stored for another underlying reads as loading.
type Loaded<T> = { underlying: string; value: T | null }
const loadOf = <T,>(l: Loaded<T> | null, underlying: string): Load<T> =>
  l?.underlying !== underlying ? { status: "loading" } : l.value === null ? { status: "error" } : { status: "ok", value: l.value }

// A minimal private client for GET /api/polymarket/trending (read-only, our own server).
async function fetchTrending(underlying: string, signal: AbortSignal): Promise<TrendingMarket[]> {
  const res = await fetch(`/api/polymarket/trending?underlyings=${encodeURIComponent(underlying)}`, { signal })
  const body = (await res.json()) as TrendingReply
  if (!res.ok || !body.ok || !Array.isArray(body.markets)) throw new Error("trending unavailable")
  return body.markets.filter((m) => typeof m?.question === "string" && Array.isArray(m.outcomes))
}

// The underlying to start from: the session's focus group, else its first group we have markets for, else BTC.
function startUnderlying(s?: Session): string {
  const groups = s?.snapshot?.groups ?? []
  const focus = s?.snapshot?.focus
  if (focus && isSignalUnderlying(focus)) return focus
  return groups.map((g) => g.underlying).find(isSignalUnderlying) ?? "BTC"
}

type Plan = { draft: Draft; exec?: ExecuteResult; auditSeq?: number }

// The "Perp + prediction-market hedge" template (Track 5). The HL perp leg becomes a normal intent (M6
// verdict, single-use approval token, ExecutePanel → testnet only); the Polymarket leg is preview only.
export function PredictionHedge({ session }: { session?: Session }) {
  const scope: "demo" | "live" = session?.target?.kind === "demo" ? "demo" : "live"
  const [underlying, setUnderlying] = useState(() => startUnderlying(session))
  const group: HedgeGroup | undefined = session?.snapshot?.groups.find((g) => g.underlying === underlying)
  const position = group?.perp && Number(group.perp.szi) !== 0 ? group.perp : undefined
  const [side, setSide] = useState<PerpSide>(() => (position && Number(position.szi) > 0 ? "long" : "short"))
  const [notional, setNotional] = useState(String(DEFAULT_PERP_USD))
  const [useOpen, setUseOpen] = useState(false)
  const [markLoad, setMark] = useState<Loaded<number> | null>(null)
  const [marketsLoad, setMarkets] = useState<Loaded<TrendingMarket[]> | null>(null)
  const mark = loadOf(markLoad, underlying)
  const markets = loadOf(marketsLoad, underlying)
  const [marketId, setMarketId] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<string | null>(null)
  const [stake, setStake] = useState<string | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    fetchMid(underlying, ctl.signal).then(
      (value) => setMark({ underlying, value }),
      () => !ctl.signal.aborted && setMark({ underlying, value: null }),
    )
    fetchTrending(underlying, ctl.signal).then(
      (value) => setMarkets({ underlying, value }),
      () => !ctl.signal.aborted && setMarkets({ underlying, value: null }),
    )
    return () => ctl.abort()
  }, [underlying])

  // The entry: the open position's when chosen, else the live mark, else the session's last mark (labelled).
  const openEntry = position ? (scope === "demo" ? (group?.mark ?? null) : Number(position.entryPx)) : null
  const entry = useOpen && openEntry ? openEntry : mark.status === "ok" ? mark.value : (group?.mark ?? null)
  const entryWords =
    useOpen && openEntry
      ? scope === "demo"
        ? "the demo mark of your open position"
        : "your open position's entry"
      : mark.status === "ok"
        ? "the live Hyperliquid mark"
        : mark.status === "loading"
          ? "loading the live mark…"
          : group?.mark
            ? "the last mark read in chat (live mark unavailable)"
            : "live mark unavailable"

  const usable = markets.status === "ok" ? hedgeMarkets(markets.value, underlying, entry ?? undefined, side) : []
  const hm = usable.find((h) => h.market.id === marketId) ?? usable[0]
  const base = { underlying, side, notionalUsd: Number(notional), entry: entry ?? 0, szDecimals: group?.szDecimals }
  const chosenOutcome = outcome ?? (hm ? hedgingOutcome(side, hm.condition) : "Yes")
  const form: HedgeForm = { ...base, outcome: chosenOutcome, stakeUsd: stake === null ? defaultStake(base) : clampStake(Number(stake)) }
  const payoff = hm ? payoffOf(form, hm) : null
  const preview = hm ? polymarketIntent(form, hm) : null
  const perp = perpLegOf(form)
  const locked = plan !== null

  function pickUnderlying(u: string) {
    setUnderlying(u)
    setMarketId(null)
    setOutcome(null)
    setStake(null)
    setUseOpen(false)
    const p = session?.snapshot?.groups.find((g) => g.underlying === u)?.perp
    setSide(p && Number(p.szi) > 0 ? "long" : "short")
  }

  function takeOpenPosition() {
    if (!position) return
    setUseOpen(true)
    setSide(Number(position.szi) > 0 ? "long" : "short")
    setNotional(String(Math.round(Math.abs(Number(position.szi)) * (openEntry ?? 0) * 100) / 100))
    setStake(null)
  }

  // A user click only: states the intent and posts its drafted event (which returns the approval token).
  function statePerpIntent() {
    const draft = perpIntent(form, Date.now())
    if (!draft) return
    setPlan({ draft })
    void postDraftEvent({ type: "drafted", draft }, scope)
  }

  return (
    <div className="min-w-0 space-y-5" data-testid="prediction-hedge">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground" data-testid="ph-context">
        {session?.target ? (
          <>
            Pre-filled from <span className="font-medium text-foreground">{targetLabel(session.target)}</span>
            {scope === "demo" && <Badge className="bg-status-drifting-bg text-status-drifting">Demo data</Badge>}
          </>
        ) : (
          "No chat portfolio: pick the legs yourself, or open this from a chat."
        )}
      </p>

      <MarketView
        underlying={underlying}
        price={mark.status === "ok" ? mark.value : null}
        side={side}
        locked={locked}
        markets={markets.status === "ok" ? usable : null}
        chosen={hm?.market.id}
        payoff={payoff && hm ? { maxLoss: payoff.summary.maxLossInRange, paid: payoff.summary.atThreshold.paid, pays: paysOf(hm.condition, chosenOutcome) } : null}
        outcome={chosenOutcome}
        onUnderlying={pickUnderlying}
        onSide={(v) => {
          setSide(v)
          setOutcome(null)
          setStake(null)
        }}
        onMarket={(id) => {
          setMarketId(id)
          setOutcome(null)
        }}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Fieldset title="Perp leg" venue="Hyperliquid · executes on testnet">
          <Field label="Underlying" htmlFor="ph-underlying">
            <select
              id="ph-underlying"
              value={underlying}
              disabled={locked}
              onChange={(e) => pickUnderlying(e.target.value)}
              className="h-9 w-full rounded-lg border border-raised bg-background/60 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              data-testid="ph-underlying"
            >
              {SIGNAL_UNDERLYINGS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Field>
          <Field label="Side">
            <Segmented
              label="Perp side"
              value={side}
              disabled={locked}
              options={[
                { value: "short", text: "Short" },
                { value: "long", text: "Long" },
              ]}
              onChange={(v) => {
                setSide(v)
                setOutcome(null)
                setStake(null)
              }}
            />
          </Field>
          <Field label="Notional (USD)" htmlFor="ph-notional">
            <Input
              id="ph-notional"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={notional}
              disabled={locked}
              onChange={(e) => {
                setNotional(e.target.value)
                setStake(null)
              }}
              className="h-9"
              data-testid="ph-notional"
            />
          </Field>
          <p className="text-sm" data-testid="ph-entry">
            Entry <span className="font-figure font-medium">{entry ? formatPrice(entry) : "—"}</span>{" "}
            <span className="text-muted-foreground">({entryWords})</span>
            {perp && (
              <span className="block text-muted-foreground">
                {formatSize(perp.size)} {underlying}
              </span>
            )}
          </p>
          {position && !locked && (
            <button
              type="button"
              onClick={() => (useOpen ? setUseOpen(false) : takeOpenPosition())}
              className="text-left text-sm text-accent underline-offset-4 hover:underline"
              data-testid="ph-use-position"
            >
              {useOpen
                ? "Use the live mark for a new leg instead"
                : `Use my open ${underlying} perp (${Number(position.szi) < 0 ? "short" : "long"} ${formatSize(Math.abs(Number(position.szi)))})`}
            </button>
          )}
        </Fieldset>

        <Fieldset title="Prediction leg" venue="Polymarket · preview only">
          <Field label="Market" htmlFor="ph-market">
            {markets.status === "loading" ? (
              <p className="text-sm text-muted-foreground">Loading Polymarket markets…</p>
            ) : markets.status === "error" ? (
              <p className="text-sm text-muted-foreground" data-testid="ph-markets-error">
                Polymarket markets are unavailable right now. Try again in a minute.
              </p>
            ) : usable.length === 0 ? (
              <p className="text-sm text-muted-foreground" data-testid="ph-markets-none">
                No trending {underlying} market with a price threshold right now.
              </p>
            ) : (
              <select
                id="ph-market"
                value={hm?.market.id}
                onChange={(e) => {
                  setMarketId(e.target.value)
                  setOutcome(null)
                }}
                className="h-9 w-full min-w-0 truncate rounded-lg border border-raised bg-background/60 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                data-testid="ph-market"
              >
                {usable.map((h) => (
                  <option key={h.market.id} value={h.market.id}>
                    {h.market.question}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {hm && (
            <>
              <Field label="Outcome">
                <Segmented
                  label="Outcome"
                  value={chosenOutcome}
                  options={hm.market.outcomes.map((o) => ({ value: o.name, text: `${o.name} ${Number((o.price * 100).toFixed(1))}¢` }))}
                  onChange={(v) => setOutcome(v)}
                />
              </Field>
              <Field label={`Stake (USD, up to ${formatUsd(MAX_STAKE_USD)})`} htmlFor="ph-stake">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="ph-stake"
                    type="number"
                    min="0"
                    max={MAX_STAKE_USD}
                    step="any"
                    inputMode="decimal"
                    value={stake ?? String(form.stakeUsd)}
                    onChange={(e) => setStake(e.target.value)}
                    onBlur={() => stake !== null && setStake(String(clampStake(Number(stake))))}
                    className="h-9 w-28"
                    data-testid="ph-stake"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={coverStake(form, hm) <= 0}
                    onClick={() => setStake(String(coverStake(form, hm)))}
                    data-testid="ph-cover"
                  >
                    Cover the perp loss
                  </Button>
                </div>
              </Field>
              {Number(stake) > MAX_STAKE_USD && (
                <p className="text-sm text-muted-foreground" data-testid="ph-stake-clamped">
                  Clamped to {formatUsd(MAX_STAKE_USD)}, the M6 per-order cap.
                </p>
              )}
            </>
          )}
        </Fieldset>
      </div>

      {payoff && hm ? (
        <section className="space-y-4 rounded-2xl border border-raised bg-background/40 p-4" aria-label="Payoff" data-testid="ph-payoff">
          <PayoffChart points={payoff.points} threshold={hm.condition.threshold} entry={form.entry} />
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" data-testid="ph-stats">
            <Stat label="Max loss in range" value={signedUsd(payoff.summary.maxLossInRange)} note={payoff.summary.lossUnbounded ? "no floor past the range" : undefined} testid="ph-stat-maxloss" />
            <Stat
              label="Breakevens"
              value={payoff.summary.breakevens.length ? shownBreakevens(payoff.summary.breakevens).map(formatPrice).join(", ") : "None"}
              testid="ph-stat-breakevens"
            />
            <Stat
              label={`At ${formatPrice(hm.condition.threshold)}`}
              value={`${signedUsd(payoff.summary.atThreshold.notPaid)} → ${signedUsd(payoff.summary.atThreshold.paid)}`}
              note={`${chosenOutcome.toUpperCase()} lost → paid`}
              testid="ph-stat-threshold"
            />
            <Stat label="Drift at threshold" value={driftWords(payoff.summary.drift, form, hm)} testid="ph-stat-drift" />
          </dl>
          <div className="space-y-1.5 text-[15px] leading-7" data-testid="ph-explain">
            {explainHedge(form, hm, payoff).map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p className="text-sm text-muted-foreground">
              Polymarket settles on its own rules (some markets pay on a touch, not the close); the chart assumes the price at expiry.
            </p>
          </div>
        </section>
      ) : (
        hm && (
          <p className="text-sm text-muted-foreground" data-testid="ph-incomplete">
            Enter a perp notional and a stake to see the payoff.
          </p>
        )
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <PerpLegCard
          form={form}
          scope={scope}
          plan={plan}
          openPosition={useOpen && !!openEntry}
          onState={statePerpIntent}
          onPlan={setPlan}
        />
        <PolymarketLegCard intent={preview} underlying={underlying} />
      </div>
      <p className="flex items-start gap-2 text-sm text-muted-foreground" data-testid="ph-only-hl">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {ONLY_HL}
      </p>
    </div>
  )
}

// BTC first on the market view.
const COINS = ["BTC", ...SIGNAL_UNDERLYINGS.filter((u) => u !== "BTC")]

// The market view on top: pick a coin, a side and a question in three clicks, and read the answer in one line.
function MarketView(props: {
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
}) {
  const { underlying, price, side, locked, markets, chosen, payoff, outcome } = props
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-raised bg-background/40 p-4" aria-label="Market view" data-testid="pm-view">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex gap-1 rounded-full bg-panel/70 p-1" role="group" aria-label="Coin">
          {COINS.map((u) => (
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
        <p className="text-sm text-muted-foreground">Related questions on Polymarket, live odds</p>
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

// A cover stake rounded to the cent can leave a second root a few cents past the threshold: show one of them.
const shownBreakevens = (xs: number[]) => xs.filter((x, i) => i === 0 || x - xs[i - 1] > xs[i - 1] * 0.001)

const signedUsd = (x: number) => `${x >= 0 ? "+" : "−"}${formatUsd(Math.abs(x))}`

// Drift only means something when the leg pays on the move the perp loses on.
function driftWords(drift: number | null, form: HedgeForm, hm: HedgeMarket): string {
  const against = (paysOf(hm.condition, form.outcome).direction === "above") === (form.side === "short")
  if (drift === null || !against) return "Not a hedge here"
  const word = Math.abs(drift) < 5 ? "Covered" : drift > 0 ? "Under-hedged" : "Over-hedged"
  return `${word} (${pct(drift, 0)} drift)`
}

function PerpLegCard({
  form,
  scope,
  plan,
  openPosition,
  onState,
  onPlan,
}: {
  form: HedgeForm
  scope: "demo" | "live"
  plan: Plan | null
  openPosition: boolean
  onState: () => void
  onPlan: (p: Plan | null) => void
}) {
  useSyncExternalStore(subscribePosted, getPosted)
  const u = form.underlying
  const d = plan?.draft
  const denied = d?.decision.kind === "deny"
  // The size at the live testnet price, for this intent only.
  const [fetched, setLive] = useState<{ id: string; preview: ExecutionPreview } | null>(null)
  const live = fetched && fetched.id === d?.id ? fetched.preview : null
  useEffect(() => {
    if (!d || denied) return
    const ctl = new AbortController()
    fetchExecutionPreview(d, ctl.signal).then((preview) => !ctl.signal.aborted && setLive({ id: d.id, preview }))
    return () => ctl.abort()
  }, [d, denied])

  let body: ReactNode
  if (openPosition) {
    body = <p className="text-sm text-muted-foreground">This leg is your open position, so there is nothing new to order on Hyperliquid.</p>
  } else if (!d) {
    const draftable = form.side === "short" && perpLegOf(form) !== null
    body = (
      <>
        <p className="text-sm text-muted-foreground">
          {form.side === "long"
            ? LONG_NOT_EXECUTABLE
            : "States a sell that opens the short, checked against the M6 caps. You approve it with a single-use key, then execute one IOC order on testnet."}
        </p>
        <Button className="h-9 rounded-full px-5" disabled={!draftable} onClick={onState} data-testid="ph-state-perp">
          State the perp intent
        </Button>
      </>
    )
  } else {
    const allow = d.decision.kind === "allow"
    const decideTo = (to: "approved" | "rejected") =>
      onPlan({ ...plan!, draft: decideAndEmit(d, to, Date.now(), (e) => void postDraftEvent(e, scope)) })
    body = (
      <>
        <p className="break-words" data-testid="ph-perp-summary">
          Sell {formatSize(live?.size ?? d.size)} {u} perp to open a short, about {formatUsd(d.notionalUsd)}.
        </p>
        <p className="break-words text-sm text-muted-foreground" data-testid="ph-perp-price">
          {live?.source === "testnet"
            ? `Size at the live testnet price, ${formatUsd(live.mid)} per ${u}, the price an order would use.`
            : denied
              ? `Size at ${formatUsd(d.notionalUsd / d.size)} per ${u}.`
              : live
                ? `Size at ${formatUsd(d.notionalUsd / d.size)} per ${u}. The live testnet price is unavailable.`
                : "Checking the live testnet price..."}
        </p>
        <p className={`break-words text-sm ${denied ? "text-destructive" : ""}`} data-testid="ph-perp-rule">
          {ruleLine(d.decision)}
        </p>
        {d.status === "drafted" && allow && (
          <div className="flex flex-wrap gap-2">
            <Button className="h-9 rounded-full px-5" onClick={() => decideTo("approved")} data-testid={`draft-approve-${u}`}>
              Approve
            </Button>
            <Button className="h-9 rounded-full px-4" variant="outline" onClick={() => decideTo("rejected")} data-testid={`draft-reject-${u}`}>
              Reject
            </Button>
          </div>
        )}
        {d.status === "drafted" && allow && approvalLost(d.id) && (
          <p className="text-sm text-muted-foreground" data-testid="ph-approval-lost">
            The approval token is missing (the post failed). Start over to state the intent again.
          </p>
        )}
        {d.status === "approved" &&
          allow &&
          (approvalRecorded(d.id) || plan?.exec ? (
            <ExecutePanel
              draft={d}
              source={scope}
              done={plan?.exec}
              onDone={({ audit, ...result }) => onPlan({ ...plan!, exec: result, auditSeq: audit?.sequenceNumber })}
            />
          ) : (
            <p className="text-sm text-muted-foreground" data-testid="ph-unrecorded">
              The server has not recorded this approval yet, so Execute is unavailable.
            </p>
          ))}
        {plan?.auditSeq !== undefined && (
          <p className="text-sm" data-testid="ph-audit">
            Recorded on the Hedera testnet audit log as #{plan.auditSeq}.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {denied ? "Nothing is sent to the exchange." : d.status === "drafted" ? "Approving records your decision only. Nothing is sent to the exchange." : ""}
        </p>
        {!plan?.exec && (
          <button type="button" onClick={() => onPlan(null)} className="text-sm text-muted-foreground underline-offset-4 hover:underline" data-testid="ph-start-over">
            Start over
          </button>
        )}
      </>
    )
  }
  const status = d ? (d.status === "drafted" ? (denied ? "Denied" : "Intent stated") : d.status === "approved" ? "Approved" : "Rejected") : null
  return (
    <section className="min-w-0 space-y-3 rounded-2xl border border-raised bg-panel/60 p-4" aria-label="Perp leg intent" data-testid="ph-perp-leg">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">Perp leg · {u}</h3>
        <Badge className="bg-raised text-foreground" data-testid="ph-perp-badge">
          Hyperliquid testnet
        </Badge>
        {status && (
          <Badge
            className={
              status === "Approved" ? "bg-status-healthy-bg text-status-healthy" : status === "Rejected" ? "bg-muted text-muted-foreground" : denied ? "bg-status-breached-bg text-status-breached" : "bg-status-drifting-bg text-status-drifting"
            }
            data-testid="ph-perp-status"
          >
            {status}
          </Badge>
        )}
      </div>
      {body}
    </section>
  )
}

function PolymarketLegCard({ intent, underlying }: { intent: ReturnType<typeof polymarketIntent>; underlying: string }) {
  return (
    <section className="min-w-0 space-y-3 rounded-2xl border border-dashed border-raised p-4" aria-label="Polymarket leg preview" data-testid="ph-poly-leg">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">Prediction leg · Polymarket</h3>
        <Badge className="bg-raised text-muted-foreground" data-testid="ph-poly-badge">
          Preview · not executable
        </Badge>
      </div>
      {intent ? (
        <>
          <p className="break-words" data-testid="ph-poly-question">
            “{intent.question}”
          </p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Item label="Outcome" value={`${intent.outcome.toUpperCase()} at ${Number((intent.price * 100).toFixed(1))}¢`} />
            <Item label="Stake" value={formatUsd(intent.stakeUsd)} />
            <Item label="Shares" value={formatSize(intent.shares)} />
            <Item label={`Pays if ${underlying} ${intent.pays.direction} ${formatPrice(intent.pays.threshold)}`} value={formatUsd(intent.payoutUsd)} />
          </dl>
          <p className="break-words text-sm text-muted-foreground" data-testid="ph-poly-why">
            {intent.why}
          </p>
          {POLYMARKET_URL.test(intent.marketUrl) && (
            <a
              href={intent.marketUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-accent underline-offset-4 hover:underline"
              data-testid="ph-poly-link"
            >
              View the market on Polymarket
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Pick a market and a stake to preview this leg.</p>
      )}
    </section>
  )
}

function Fieldset({ title, venue, children }: { title: string; venue: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-3 rounded-2xl border border-raised bg-background/40 p-4">
      <legend className="sr-only">{title}</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="font-medium" aria-hidden="true">
          {title}
        </h3>
        <span className="text-xs text-muted-foreground">{venue}</span>
      </div>
      {children}
    </fieldset>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="block text-xs text-muted-foreground">
          {label}
        </label>
      ) : (
        <p className="text-xs text-muted-foreground">{label}</p>
      )}
      {children}
    </div>
  )
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string
  value: T
  options: { value: T; text: string }[]
  onChange: (v: T) => void
  disabled?: boolean
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg bg-white/5 p-0.5">
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          size="sm"
          variant={value === o.value ? "secondary" : "ghost"}
          aria-pressed={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.text}
        </Button>
      ))}
    </div>
  )
}

function Stat({ label, value, note, testid }: { label: string; value: string; note?: string; testid: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-panel/70 px-3 py-2.5" data-testid={testid}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-figure text-[13px] font-medium break-words">{value}</dd>
      {note && <dd className="text-xs text-subtle">{note}</dd>}
    </div>
  )
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words font-medium">{value}</dd>
    </div>
  )
}
