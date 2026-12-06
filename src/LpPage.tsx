import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Link, useSearchParams } from "react-router"
import { ExternalLink, TriangleAlert } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { PerpLegCard, type Plan } from "@/PredictionHedge"
import { postDraftEvent } from "@/lib/audit/postEvent"
import { formatUsd, type Market } from "@/lib/hedge"
import { fetchMarket } from "@/lib/hyperliquid"
import { fetchLpPositions, ilVsHodl, orient, perpFor, rangeMid, type LpPosition, type Oriented } from "@/lib/lp"
import { fetchAaveRates, loop, type AaveRates } from "@/lib/marginLoop"
import { perpIntent, type HedgeForm } from "@/lib/predictionHedge"
import { initialList } from "@/lib/watchlist"

// /app/lp (v4 Track 5): hedge a Uniswap v3 LP and a spot-margin loop with a Hyperliquid short. Everything shown is
// read live (Uniswap and Aave on Ethereum, Hyperliquid). Only the perp leg can become an intent; the LP and the
// borrow are steps you do yourself.
const pct = (x: number, d = 2) => `${x >= 0 ? "" : "−"}${Math.abs(x).toFixed(d)}%`
const num = (x: number, d = 4) => x.toLocaleString("en-US", { maximumFractionDigits: d })

// undefined while reading, null when the read failed; retry() reads again.
function useMarket(coin: string) {
  const [m, setM] = useState<{ coin: string; market: Market | null } | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctl = new AbortController()
    fetchMarket(coin, ctl.signal).then(
      (market) => !ctl.signal.aborted && setM({ coin, market }),
      () => !ctl.signal.aborted && setM({ coin, market: null }),
    )
    return () => ctl.abort()
  }, [coin, attempt])
  const retry = () => {
    setM(null)
    setAttempt((a) => a + 1)
  }
  return [m?.coin === coin ? m.market : undefined, retry] as const
}

// One read per wallet for the visit: the auto-pick and the position list share it.
const lpReads = new Map<string, Promise<LpPosition[]>>()
function readLp(address: string): Promise<LpPosition[]> {
  const k = address.toLowerCase()
  let p = lpReads.get(k)
  if (!p) {
    p = fetchLpPositions(address)
    p.catch(() => lpReads.delete(k))
    lpReads.set(k, p)
  }
  return p
}

// With no wallet picked, open on the first wallet in the book that holds an LP position (else the first wallet).
function useAutoPick(named: { address: string }[], skip: boolean): string | null | undefined {
  const [pick, setPick] = useState<string | null | undefined>(named.length <= 1 ? (named[0]?.address ?? null) : undefined)
  const list = named.map((w) => w.address).join(",")
  useEffect(() => {
    if (skip || named.length <= 1) return
    let live = true
    void Promise.all(named.map((w) => readLp(w.address).then((l) => l.length > 0, () => false))).then((has) => {
      if (live) setPick(named[has.indexOf(true)]?.address ?? named[0].address)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, skip])
  return pick
}

export function LpPage() {
  const [params, setParams] = useSearchParams()
  const wallets = useMemo(initialList, [])
  const param = params.get("address")
  const named = wallets.map((w, i) => ({ address: w.address, name: w.label ?? `Wallet ${i + 1}` }))
  if (param && !named.some((w) => w.address.toLowerCase() === param.toLowerCase())) named.push({ address: param, name: `Wallet ${named.length + 1}` })
  const auto = useAutoPick(named, !!param)
  const address = param ?? auto ?? null

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 md:px-6" data-testid="lp-page">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">LP and margin</h1>
        <p className="text-muted-foreground">Hedge a Uniswap position or a spot-margin loop with a Hyperliquid short. Live from Uniswap, Aave and Hyperliquid.</p>
      </header>
      <section aria-labelledby="lp-title" className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <BrandMark id="uniswap" className="size-8 rounded-lg" />
          <h2 id="lp-title" className="text-lg font-semibold">
            Uniswap v3 positions
          </h2>
          <span className="flex-1" />
          {named.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Wallet</span>
              <select
                value={address ?? ""}
                onChange={(e) => setParams({ address: e.target.value }, { replace: true })}
                className="h-9 rounded-lg border border-border bg-card px-2.5 text-sm"
                data-testid="lp-wallet"
              >
                {named.map((w) => (
                  <option key={w.address} value={w.address}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {!param && auto === undefined ? (
          <div className="h-40 animate-pulse rounded-2xl bg-raised/40" aria-busy="true" aria-label="Finding the wallet with an LP position" />
        ) : address ? (
          <Positions key={address} address={address} />
        ) : (
          <p className="text-sm text-muted-foreground">
            No wallets yet.{" "}
            <Link to="/app/portfolio" className="text-accent underline-offset-4 hover:underline">
              Add one in Portfolio
            </Link>
          </p>
        )}
      </section>
      <MarginLoop />
    </main>
  )
}

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ok"; positions: LpPosition[] }

function Positions({ address }: { address: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    readLp(address).then(
      (positions) => !ctl.signal.aborted && setLoad({ state: "ok", positions }),
      (e: unknown) => !ctl.signal.aborted && setLoad({ state: "error", message: e instanceof Error ? e.message : "Could not read Uniswap positions" }),
    )
    return () => ctl.abort()
  }, [address])
  if (load.state === "loading") return <div className="h-40 animate-pulse rounded-2xl bg-raised/40" aria-busy="true" aria-label="Reading Uniswap positions" />
  if (load.state === "error")
    return (
      <p role="alert" className="rounded-xl border border-status-breached/30 bg-[#34141b] px-4 py-3 text-sm text-status-breached" data-testid="lp-error">
        {load.message}
      </p>
    )
  const rows = load.positions.map((p) => ({ p, o: orient(p) }))
  if (rows.length === 0)
    return (
      <p className="text-sm text-muted-foreground" data-testid="lp-empty">
        No open Uniswap v3 positions on Ethereum in this wallet.
      </p>
    )
  const current = rows.find((r) => r.p.tokenId === picked && r.o) ?? rows.find((r) => r.o)
  return (
    <div className="space-y-4">
      <ul className="grid gap-3 md:grid-cols-2" data-testid="lp-positions">
        {rows.map(({ p, o }) => (
          <li key={p.tokenId}>
            <PositionCard p={p} o={o} selected={current?.p.tokenId === p.tokenId} onSelect={o ? () => setPicked(p.tokenId) : undefined} />
          </li>
        ))}
      </ul>
      {current?.o && <LpExplainer o={current.o} />}
      {current?.o && <LpHedge key={current.p.tokenId} p={current.p} o={current.o} />}
    </div>
  )
}

// The LP hedge in one picture and four lines, at a small drop of the volatile coin, from this position's own numbers.
function LpExplainer({ o }: { o: Oriented }) {
  const coin = perpFor(o.volatile)
  // A drop that keeps the position in range (at most 2%; a tight range gains coin fast, so bigger moves need the short resized): out of range the LP is all coin and needs a new hedge.
  const drop = o.inRange ? Math.max(1, Math.min(2, Math.floor(((o.price - o.lower) / o.price) * 100))) : 2
  const lowered = o.price * (1 - drop / 100)
  const at = o.amountsAt(lowered)
  const lpLoss = o.valueUsd - (at.volatileAmount * lowered + at.stableAmount)
  const shortPays = o.delta * (o.price - lowered)
  const net = shortPays - lpLoss
  const signed = (n: number) => `${n < 0 ? "−" : "+"}${formatUsd(Math.abs(n))}`
  return (
    <section aria-label="How the LP hedge works" className="grid gap-4 rounded-2xl border border-accent/30 bg-accent/5 p-4 md:grid-cols-[minmax(0,1fr)_14rem]" data-testid="lp-explainer">
      <ol className="space-y-2 text-sm">
        <li>
          Your Uniswap LP holds <b className="font-figure">{num(o.volatileAmount, 3)} {coin}</b> ({formatUsd(o.volatileAmount * o.price)}), so you are long {coin}.
        </li>
        <li>
          If {coin} drops {drop}%, the LP loses <b className="font-figure text-status-breached">{formatUsd(lpLoss)}</b>, more than just holding would: that gap is impermanent loss.
        </li>
        <li>
          Midbook shorts <b className="font-figure">{num(o.delta, 3)} {coin}</b> perp on Hyperliquid. On that drop the short pays{" "}
          <b className="font-figure text-status-healthy">{signed(shortPays)}</b>, so the LP stays delta-neutral.
        </li>
        <li className="font-medium" data-testid="lp-explainer-net">
          Net on the drop: {signed(net)}, and you keep the fees ({formatUsd(o.feesUsd)} so far).
        </li>
      </ol>
      <div className="lp-anim relative h-36 overflow-hidden rounded-xl bg-background/60 p-3 text-[11px]" aria-hidden="true">
        <span className="absolute top-2 left-3 text-muted-foreground">{coin} price</span>
        <span className="lp-anim-price absolute left-3 h-0.5 w-[calc(100%-1.5rem)] rounded bg-foreground/70" />
        <div className="absolute inset-x-3 bottom-3 flex items-end gap-2">
          <div className="flex flex-1 flex-col items-center gap-1">
            <div className="lp-anim-lp w-full rounded-t bg-status-breached/60" />
            <span>LP</span>
          </div>
          <div className="flex flex-1 flex-col items-center gap-1">
            <div className="lp-anim-short w-full rounded-t bg-status-healthy/60" />
            <span>Short</span>
          </div>
          <div className="flex flex-1 flex-col items-center gap-1">
            <div className="h-10 w-full rounded-t bg-accent/60" />
            <span>Net</span>
          </div>
        </div>
      </div>
    </section>
  )
}

function RangeBar({ o }: { o: Oriented }) {
  // The range in the middle 60% of the bar; the price marker is clamped to the bar.
  const span = o.upper - o.lower
  const at = Math.min(1, Math.max(0, 0.2 + (0.6 * (o.price - o.lower)) / span))
  return (
    <div className="relative mt-2 h-2 rounded-full bg-raised" aria-hidden="true">
      <div className={`absolute inset-y-0 left-[20%] w-[60%] rounded-full ${o.inRange ? "bg-status-healthy/50" : "bg-status-drifting/40"}`} />
      <div className="absolute -top-1 h-4 w-0.5 rounded bg-foreground" style={{ left: `${at * 100}%` }} />
    </div>
  )
}

function PositionCard({ p, o, selected, onSelect }: { p: LpPosition; o: Oriented | null; selected: boolean; onSelect?: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      aria-pressed={selected}
      data-testid="lp-position"
      className={`w-full rounded-2xl border p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
        selected ? "border-accent/60 bg-accent/5" : "border-raised bg-panel/60 hover:bg-raised/40"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">
          {p.token0.symbol}/{p.token1.symbol}
        </span>
        <span className="rounded-md bg-raised px-1.5 py-0.5 font-figure text-xs">{(p.fee / 10_000).toFixed(2)}%</span>
        {o && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${o.inRange ? "bg-status-healthy-bg text-status-healthy" : "bg-status-drifting/15 text-status-drifting"}`}
            data-testid="lp-in-range"
          >
            {o.inRange ? "In range" : "Out of range"}
          </span>
        )}
        <span className="flex-1" />
        <span className="font-figure text-xs text-subtle">#{p.tokenId}</span>
      </div>
      {o ? (
        <>
          <RangeBar o={o} />
          <div className="mt-1.5 flex justify-between font-figure text-xs text-muted-foreground">
            <span>{formatUsd(o.lower)}</span>
            <span className="text-foreground">{formatUsd(o.price)}</span>
            <span>{formatUsd(o.upper)}</span>
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
            <Stat label="Value" value={formatUsd(o.valueUsd)} />
            <Stat label="Fees to collect" value={formatUsd(o.feesUsd)} testId="lp-fees" />
            <Stat label="Delta" value={`${num(o.delta, 3)} ${perpFor(o.volatile)}`} testId="lp-delta" />
          </dl>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          {num(p.amount0)} {p.token0.symbol} + {num(p.amount1)} {p.token1.symbol}. Not priced: neither leg is a stablecoin.
        </p>
      )}
    </button>
  )
}

function Stat({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate font-figure font-medium" data-testid={testId}>
        {value}
      </dd>
    </div>
  )
}

function LpHedge({ p, o }: { p: LpPosition; o: Oriented }) {
  const coin = perpFor(o.volatile)
  const [market] = useMarket(coin)
  const [entry, setEntry] = useState(() => Math.round(rangeMid(o)))
  const [hedgePct, setHedgePct] = useState(100)
  const [plan, setPlan] = useState<Plan | null>(null)
  const il = ilVsHodl(o, entry > 0 ? entry : rangeMid(o))
  const mark = market?.markPx ?? o.price
  const size = (o.delta * hedgePct) / 100
  const form: HedgeForm = { underlying: coin, side: "short", notionalUsd: size * mark, entry: mark, szDecimals: market?.szDecimals, outcome: "", stakeUsd: 0 }
  const state = () => {
    const draft = perpIntent(form, Date.now())
    if (!draft) return
    setPlan({ draft })
    void postDraftEvent({ type: "drafted", draft }, "live")
  }
  return (
    <section aria-label="Hedge this position" className="grid gap-4 rounded-2xl border border-raised bg-panel/40 p-4 lg:grid-cols-2" data-testid="lp-hedge">
      <div className="min-w-0 space-y-4">
        <h3 className="font-semibold">
          Hedge {o.volatile}/{o.stable} #{p.tokenId}
        </h3>
        <div className="space-y-1.5">
          <p className="text-sm">
            IL vs HODL{" "}
            <span className={`font-figure font-medium ${il.ilUsd < 0 ? "text-status-breached" : ""}`} data-testid="lp-il">
              {formatUsd(il.ilUsd)} ({pct(il.ilPct)})
            </span>
            , fees earned <span className="font-figure">{formatUsd(o.feesUsd)}</span>
          </p>
          <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            Entry price
            <input
              type="number"
              value={entry}
              min={0}
              onChange={(e) => setEntry(e.target.valueAsNumber)}
              className="h-7 w-28 rounded-md border border-border bg-card px-2 font-figure text-foreground"
              data-testid="lp-entry"
            />
            <span>Defaults to the middle of the range. Set it to the price you deposited at.</span>
          </label>
        </div>
        <div className="space-y-2 rounded-xl bg-background/50 p-3">
          <p className="text-sm">
            The LP is long <span className="font-figure font-medium">{num(o.delta, 3)} {coin}</span>. A short of the same size makes it delta-neutral while it
            stays in range.
          </p>
          <label className="block text-sm">
            <span className="flex justify-between">
              <span>Hedge</span>
              <span className="font-figure" data-testid="lp-hedge-pct">
                {hedgePct}%
              </span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={hedgePct}
              onChange={(e) => {
                setHedgePct(e.target.valueAsNumber)
                setPlan(null)
              }}
              className="w-full accent-[var(--accent)]"
              aria-label="Hedge percent"
              data-testid="lp-hedge-slider"
            />
          </label>
          <p className="text-sm" data-testid="lp-hedge-size">
            Short <span className="font-figure font-medium">{num(size, 4)} {coin}</span> ≈ {formatUsd(size * mark)} on Hyperliquid at {formatUsd(mark)}
            {market && <span className="text-muted-foreground">, funding {pct(market.funding * 24 * 365 * 100)} a year</span>}
          </p>
        </div>
        <Steps
          items={[
            <>Keep the position on Uniswap; rebalance or close it there when it leaves the range.</>,
            <>State the short on the right, approve it, and execute it on Hyperliquid testnet.</>,
            <>Move the hedge % when the delta changes as the price moves.</>,
          ]}
          link={{ href: `https://app.uniswap.org/positions/v3/ethereum/${p.tokenId}`, label: "Open the position on Uniswap" }}
        />
      </div>
      <PerpLegCard form={form} scope="live" plan={plan} openPosition={false} onState={state} onPlan={setPlan} />
    </section>
  )
}

function Steps({ items, link }: { items: ReactNode[]; link?: { href: string; label: string } }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium tracking-wider text-subtle uppercase">You do these</p>
      <ol className="space-y-1.5 text-sm">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2">
            <span className="grid size-5 shrink-0 place-items-center rounded-full border border-border font-figure text-[10px] text-subtle">{i + 1}</span>
            <span className="min-w-0">{x}</span>
          </li>
        ))}
      </ol>
      {link && (
        <a href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent underline-offset-4 hover:underline">
          {link.label} <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      )}
    </div>
  )
}

const RATES_KEY = "midbook.aave.v1"
function cachedRates(): AaveRates | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(RATES_KEY) ?? "null") as { at: number; r: AaveRates } | null
    return c && Date.now() - c.at < 6 * 3600_000 ? c.r : undefined
  } catch {
    return undefined
  }
}

// Read when the console opens, so the margin card has rates before anyone opens LP.
export function warmAaveRates() {
  if (cachedRates()) return
  fetchAaveRates().then((r) => localStorage.setItem(RATES_KEY, JSON.stringify({ at: Date.now(), r })), () => {})
}

function MarginLoop() {
  const [market, retryMarket] = useMarket("ETH")
  // The last rates read show at once (marked by the fresh read replacing them), so the card is never empty.
  const [rates, setRates] = useState<AaveRates | null | undefined>(cachedRates)
  const [equity, setEquity] = useState(10_000)
  const [leverage, setLeverage] = useState(2)
  const [perpLev, setPerpLev] = useState(4)
  const [plan, setPlan] = useState<Plan | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fetchAaveRates(ctl.signal).then(
      (r) => {
        localStorage.setItem(RATES_KEY, JSON.stringify({ at: Date.now(), r }))
        if (!ctl.signal.aborted) setRates(r)
      },
      () => !ctl.signal.aborted && setRates((x) => x ?? null),
    )
    return () => ctl.abort()
  }, [])
  const ready = market && rates
  const r = ready ? loop({ equityUsd: equity, leverage, perpLeverage: perpLev, price: market.markPx, fundingApr: market.funding * 24 * 365 * 100, rates }) : null
  const form: HedgeForm | null =
    ready && r ? { underlying: "ETH", side: "short", notionalUsd: r.spotUsd, entry: market.markPx, szDecimals: market.szDecimals, outcome: "", stakeUsd: 0 } : null
  const state = () => {
    const draft = form && perpIntent(form, Date.now())
    if (!draft) return
    setPlan({ draft })
    void postDraftEvent({ type: "drafted", draft }, "live")
  }
  return (
    <section aria-labelledby="loop-title" className="space-y-4" data-testid="margin-loop">
      <div>
        <h2 id="loop-title" className="text-lg font-semibold">
          Spot-margin loop
        </h2>
        <p className="text-sm text-muted-foreground">Supply USDC on Aave, borrow more, buy ETH and keep it supplied, then short the same ETH on Hyperliquid.</p>
      </div>
      {rates === null && (
        <p role="alert" className="text-sm text-status-breached">
          Could not read Aave rates just now.
        </p>
      )}
      {market === null && (
        <p role="alert" className="text-sm text-status-breached" data-testid="loop-market-error">
          Could not read the Hyperliquid ETH price just now.{" "}
          <button type="button" className="underline" onClick={retryMarket}>
            Retry
          </button>
        </p>
      )}
      {!r || !form ? (
        rates !== null && market !== null && <div className="h-40 animate-pulse rounded-2xl bg-raised/40" aria-busy="true" aria-label="Reading Aave and Hyperliquid" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-4 rounded-2xl border border-raised bg-panel/40 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Num label="Your USDC" value={equity} step={1000} onChange={(v) => (setEquity(v), setPlan(null))} testId="loop-equity" />
              <Num label="Leverage (x)" value={leverage} step={0.25} onChange={(v) => (setLeverage(v), setPlan(null))} testId="loop-leverage" />
              <Num label="Perp leverage (x)" value={perpLev} step={1} onChange={(v) => (setPerpLev(v), setPlan(null))} testId="loop-perp-leverage" />
            </div>
            <p className="text-xs text-muted-foreground" data-testid="loop-live">
              Live: ETH {formatUsd(market!.markPx)} · funding {pct(market!.funding * 24 * 365 * 100)} · Aave ETH supply {pct(rates!.wethSupplyApr)} · USDC borrow{" "}
              {pct(rates!.usdcBorrowApr)} · ETH liquidation threshold {rates!.wethLiquidationThreshold}%
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Leg
                title="Spot leg on Aave"
                lines={[
                  [`${num(r.eth, 3)} ETH supplied`, formatUsd(r.spotUsd)],
                  ["USDC borrowed", formatUsd(r.debtUsd)],
                  ["Health factor", Number.isFinite(r.healthFactor) ? r.healthFactor.toFixed(2) : "No debt"],
                  ["Liquidated if ETH falls to", r.spotLiqPrice > 0 ? formatUsd(r.spotLiqPrice) : "Never"],
                ]}
                testId="loop-spot"
              />
              <Leg
                title="Perp leg on Hyperliquid"
                lines={[
                  [`${num(r.eth, 3)} ETH short`, formatUsd(r.spotUsd)],
                  ["Margin", formatUsd(r.perpMarginUsd)],
                  ["Liquidated if ETH rises to", `≈ ${formatUsd(r.perpLiqPrice)}`],
                ]}
                testId="loop-perp"
              />
            </div>
            <p className="text-sm">
              Net APY on {formatUsd(r.capital)} of capital:{" "}
              <span className={`font-figure font-semibold ${r.netApy >= 0 ? "text-status-healthy" : "text-status-breached"}`} data-testid="loop-apy">
                {pct(r.netApy)}
              </span>{" "}
              <span className="text-muted-foreground">({formatUsd(r.yearlyUsd)} a year at today's rates)</span>
            </p>
            {(r.warn || r.overLtv) && (
              <p className="flex gap-2 rounded-xl border border-status-drifting/40 bg-[#2e2410]/50 px-3 py-2 text-sm text-status-drifting" data-testid="loop-warn">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {r.overLtv
                  ? `Aave lends at most ${rates!.wethLtv}% of ETH's value, so ${leverage}x is out of reach (max ${r.maxLeverage.toFixed(2)}x).`
                  : `Close to liquidation: ${pct(r.downside * 100, 0)} down to the Aave liquidation, ${pct(r.upside * 100, 0)} up to the perp's.`}
              </p>
            )}
            <Steps
              items={[
                <>Supply {formatUsd(equity)} USDC on Aave v3.</>,
                <>
                  Borrow {formatUsd(r.debtUsd)} USDC, buy {num(r.eth, 3)} ETH and supply it.
                </>,
                <>Short {num(r.eth, 3)} ETH on Hyperliquid: state it on the right.</>,
              ]}
              link={{ href: "https://app.aave.com/", label: "Open Aave" }}
            />
          </div>
          <PerpLegCard form={form} scope="live" plan={plan} openPosition={false} onState={state} onPlan={setPlan} />
        </div>
      )}
    </section>
  )
}

function Num({ label, value, step, onChange, testId }: { label: string; value: number; step: number; onChange: (v: number) => void; testId: string }) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input
        type="number"
        value={value}
        min={step}
        step={step}
        onChange={(e) => Number.isFinite(e.target.valueAsNumber) && e.target.valueAsNumber > 0 && onChange(e.target.valueAsNumber)}
        className="h-9 w-full rounded-lg border border-border bg-card px-2.5 font-figure"
        data-testid={testId}
      />
    </label>
  )
}

function Leg({ title, lines, testId }: { title: string; lines: [string, string][]; testId: string }) {
  return (
    <div className="rounded-xl bg-background/50 p-3" data-testid={testId}>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <dl className="space-y-1 text-sm">
        {lines.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-figure">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
