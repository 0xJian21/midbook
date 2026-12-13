import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { useOutletContext, useSearchParams } from "react-router"
import { ChevronDown, Newspaper, Wallet, X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { AuditLog } from "@/AuditLog"
import type { SignalsContext } from "@/ConsoleLayout"
import { PortfolioView } from "@/PortfolioView"
import type { OnDraftEvent } from "@/lib/draft"
import { DEMO_PORTFOLIO, demoHistory, type DataSource } from "@/lib/demo"
import { aggregatePortfolios } from "@/lib/aggregate"
import { fetchAgentEns, fetchEnsAddress, fetchEnsIdentity, type EnsIdentity } from "@/lib/ens"
import { aggregateHistories, pickHistory, RANGE_WIDTH, type History, type Range } from "@/lib/history"
import { ADDRESS_RE, fetchPortfolio, type Portfolio } from "@/lib/hyperliquid"
import { cachedHistories, loadHistory } from "@/lib/historyCache"
import {
  addAddress,
  initialList,
  INVALID_ADDRESS,
  clusterNameKey,
  removeAddress,
  setIncluded,
  isDemoList,
  watchlistKey,
  type WatchEntry,
} from "@/lib/watchlist"
import { AnalysePanel } from "@/AnalysePanel"
import { PortfolioDashboard } from "@/PortfolioDashboard"
import { PortfolioHero } from "@/PortfolioHero"
import { Breakdown, Insights, Movers, NewsColumn, TopGroups } from "@/PortfolioSections"
import { movers } from "@/lib/breakdown"
import { loadPermissions } from "@/lib/permissions"
import { analysePortfolio, itemsOf } from "@/lib/portfolioModel"
import { readLinks, rowsOf, summaryOf } from "@/lib/portfolioRows"
import { groupLegs } from "@/lib/hedge"
import { fetchPredictionPositions, type PredictionPosition } from "@/lib/predictions"

const LinkMap = lazy(() => import("@/LinkMap"))

// Portfolio v4 (after Jupiter [09][10]): Overview, Positions, Link map and Activity, kept in ?tab=.
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "positions", label: "Positions" },
  { id: "map", label: "Link map" },
  { id: "activity", label: "Activity" },
] as const
type Tab = (typeof TABS)[number]["id"]

// Portfolio and history load separately and fail independently: a failed history never hides the positions,
// and it makes the Net PnL '—' for any selection that includes the address. A portfolio is loaded once per
// address; history is loaded for the selected range and cached by the days it covers (see pickHistory).
type Loaded = { portfolio: Portfolio | null; error: string | null }
type Hist = { items: History[]; error: string | null; failed: Range | null }

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const key = (address: string) => address.toLowerCase()

const without = <T,>(r: Record<string, T>, k: string) => Object.fromEntries(Object.entries(r).filter(([x]) => x !== k))

const DEMO_VIEW = aggregatePortfolios([{ address: "demo", portfolio: DEMO_PORTFOLIO }])
const DEMO_HISTORY = demoHistory()

function initialWatchlist(paramAddress: string): WatchEntry[] {
  const saved = initialList()
  if (!ADDRESS_RE.test(paramAddress)) return saved
  const added = addAddress(saved, paramAddress)
  return added.ok ? added.list : saved
}

export function Console({ onDraftEvent }: { onDraftEvent?: OnDraftEvent }) {
  const [params, setParams] = useSearchParams()
  const signals = useOutletContext<SignalsContext | null>()
  const paramAddress = params.get("address") ?? ""
  const demo = !paramAddress && params.get("demo") === "1"
  const [draft, setDraft] = useState(paramAddress)
  const [formError, setFormError] = useState<string | null>(null)
  const [watchlist, setWatchlist] = useState(() => initialWatchlist(paramAddress))
  const [clusterName, setClusterName] = useState(() => localStorage.getItem(clusterNameKey()) || "My cluster")
  const [resolving, setResolving] = useState(false)
  // Open while setting up (no wallets yet, or one just passed in the link); a dropdown after that.
  const [walletsOpen, setWalletsOpen] = useState(() => watchlist.length === 0 || paramAddress !== "")
  const tab: Tab = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as Tab) : "overview"
  const setTab = (t: Tab) =>
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (t === "overview") next.delete("tab")
      else next.set("tab", t)
      return next
    })
  // Polymarket positions per address (keyless data API); an EOA usually has none.
  const [predictions, setPredictions] = useState<Record<string, { list: PredictionPosition[]; failed: boolean }>>({})
  const [range, setRange] = useState<Range>("30D")
  // "Today" for the history windows is fixed when the console opens, so a render and a fetch always agree on
  // which days a range means. Reload to roll over midnight.
  const [now] = useState(Date.now)
  const [portfolios, setPortfolios] = useState<Record<string, Loaded>>({})
  const [histories, setHistories] = useState<Record<string, Hist>>(() =>
    Object.fromEntries(watchlist.map((e) => [key(e.address), { items: cachedHistories(e.address, now), error: null, failed: null }])),
  )
  // ENS identity per address (null: asked, no name) and the agent's own ENS. Display only; a miss shows the short address.
  const [names, setNames] = useState<Record<string, EnsIdentity | null>>({})
  const [agentEns, setAgentEns] = useState<EnsIdentity | null>(null)
  // In-flight requests, "p:<address>" and "h:<address>". Aborted on remove, retry, a wider range and unmount.
  const asked = useRef<Record<string, true>>({})
  const fetching = useRef(new Map<string, { range?: Range; ctrl: AbortController }>())
  const cancel = (id: string) => {
    fetching.current.get(id)?.ctrl.abort()
    fetching.current.delete(id)
  }

  const paramInvalid = paramAddress !== "" && !ADDRESS_RE.test(paramAddress)
  const error = formError ?? (paramInvalid ? INVALID_ADDRESS : null)

  useEffect(() => {
    localStorage.setItem(watchlistKey(), JSON.stringify(watchlist))
  }, [watchlist])

  useEffect(
    () => () => {
      for (const { ctrl } of fetching.current.values()) ctrl.abort()
      fetching.current.clear()
    },
    [],
  )

  // The demo view never calls the info API. Portfolios are always fetched fresh, never read from storage.
  useEffect(() => {
    if (demo) return
    for (const { address } of watchlist) {
      const k = key(address)
      const id = `p:${k}`
      if (portfolios[k] || fetching.current.has(id)) continue
      const ctrl = new AbortController()
      fetching.current.set(id, { ctrl })
      const done = (r: Loaded) => {
        if (ctrl.signal.aborted) return
        fetching.current.delete(id)
        setPortfolios((prev) => ({ ...prev, [k]: r }))
      }
      fetchPortfolio(address, ctrl.signal).then(
        (portfolio) => done({ portfolio, error: null }),
        (e: unknown) => done({ portfolio: null, error: message(e) }),
      )
    }
  }, [watchlist, portfolios, demo])

  useEffect(() => {
    if (demo) return
    for (const { address } of watchlist) {
      const k = key(address)
      const id = `m:${k}`
      if (predictions[k] || fetching.current.has(id)) continue
      const ctrl = new AbortController()
      fetching.current.set(id, { ctrl })
      const done = (r: { list: PredictionPosition[]; failed: boolean }) => {
        if (ctrl.signal.aborted) return
        fetching.current.delete(id)
        setPredictions((prev) => ({ ...prev, [k]: r }))
      }
      fetchPredictionPositions(address, ctrl.signal).then(
        (list) => done({ list, failed: false }),
        () => done({ list: [], failed: true }),
      )
    }
  }, [watchlist, predictions, demo])

  // History for the selected range. Reuses a cached one that covers it; otherwise fetches from the range's
  // own start. A wider request replaces a narrower one in flight, so 7D data never shows after a 30D click.
  useEffect(() => {
    if (demo) return
    for (const { address } of watchlist) {
      const k = key(address)
      const id = `h:${k}`
      const h = histories[k]
      if (h?.failed === range || pickHistory(h?.items ?? [], range, now)) continue
      const cur = fetching.current.get(id)
      if (cur?.range !== undefined && RANGE_WIDTH[cur.range] >= RANGE_WIDTH[range]) continue
      cancel(id)
      const ctrl = new AbortController()
      fetching.current.set(id, { range, ctrl })
      const done = (update: (h: Hist) => Hist) => {
        if (ctrl.signal.aborted) return
        fetching.current.delete(id)
        setHistories((prev) => ({ ...prev, [k]: update(prev[k] ?? { items: [], error: null, failed: null }) }))
      }
      loadHistory(address, range, now).then(
        (value) =>
          done((p) => ({
            items: [...p.items.filter((i) => !(value.windowStart <= i.windowStart && value.lastDay >= i.lastDay)), value],
            error: null,
            failed: null,
          })),
        (e: unknown) => done((p) => ({ ...p, error: message(e), failed: range })),
      )
    }
  }, [watchlist, histories, range, now, demo])

  async function submit(e: FormEvent) {
    e.preventDefault()
    let next = draft.trim()
    if (!next) return
    // An ENS name (anything with a dot that is not an address) is resolved to the address it points to.
    let label: string | undefined
    if (!next.startsWith("0x") && next.includes(".")) {
      setResolving(true)
      const address = await fetchEnsAddress(next)
      setResolving(false)
      if (!address) return setFormError(`${next} does not point to an address.`)
      label = next.toLowerCase()
      next = address
    }
    const added = addAddress(watchlist, next)
    if (!added.ok) return setFormError(added.error)
    setFormError(null)
    setWatchlist(label ? added.list.map((x) => (x.address === next ? { ...x, label } : x)) : added.list)
    setDraft("")
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.set("address", next)
      return n
    })
  }

  function forget(address: string) {
    const k = key(address)
    cancel(`p:${k}`)
    cancel(`h:${k}`)
    cancel(`m:${k}`)
    setPredictions((prev) => without(prev, k))
    setPortfolios((prev) => without(prev, k))
    setHistories((prev) => without(prev, k))
  }

  function remove(address: string) {
    setWatchlist((l) => removeAddress(l, address))
    forget(address)
    if (key(paramAddress) === key(address))
      setParams((p) => {
        const n = new URLSearchParams(p)
        n.delete("address")
        return n
      })
  }

  useEffect(() => {
    let live = true
    void fetchAgentEns().then((a) => live && setAgentEns(a))
    return () => {
      live = false
    }
  }, [])

  const addressList = watchlist.map((e) => key(e.address)).join(",")
  useEffect(() => {
    // Once per address; not cancelled on cleanup, so a StrictMode re-run does not lose the answer.
    for (const k of addressList.split(",").filter(Boolean)) {
      if (k in asked.current) continue
      asked.current[k] = true
      void fetchEnsIdentity(k).then((id) => setNames((n) => ({ ...n, [k]: id })))
    }
  }, [addressList])

  const retry = forget

  const selected = watchlist
    .filter((e) => e.included)
    .map((e) => {
      const k = key(e.address)
      return { address: e.address, portfolio: portfolios[k]?.portfolio ?? null, history: pickHistory(histories[k]?.items ?? [], range, now) }
    })
  const view = demo ? DEMO_VIEW : aggregatePortfolios(selected)
  const history = demo ? DEMO_HISTORY : aggregateHistories(selected.map((s) => s.history))
  const isEmpty = view.positions.length === 0 && view.balances.length === 0
  const showChip = view.contributing.length > 0 && !isEmpty
  const liveScope = selected
    .map((e) => key(e.address))
    .sort()
    .join(",")
  const source: DataSource = demo ? "demo" : "live"
  const updatedAt = Math.max(view.fetchedAt ?? 0, history?.fetchedAt ?? 0) || null
  // Loading until a fetch has failed: the history effect starts one for any ticked address the cache does not
  // cover, so "no history and no failure for this range" is always a load in flight, never a skipped click.
  const loading = !demo && history === null && selected.every((s) => s.history !== null || histories[key(s.address)]?.failed !== range)
  const loadedNow = demo
    ? [{ address: "demo", portfolio: DEMO_PORTFOLIO }]
    : selected.flatMap((s) => (s.portfolio ? [{ address: s.address, portfolio: s.portfolio }] : []))
  // Stable between renders while the same portfolios are loaded, so the overview and the map do not re-lay out.
  const loadedKey = loadedNow.map((l) => `${l.address}:${l.portfolio.fetchedAt}`).join(",")
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loaded = useMemo(() => loadedNow, [loadedKey])
  const items = useMemo(() => itemsOf(loaded), [loaded])
  const predictionList = demo ? [] : selected.flatMap((s) => predictions[key(s.address)]?.list ?? [])
  const predictionsFailed = !demo && selected.some((s) => predictions[key(s.address)]?.failed)
  // Per-wallet rows for the summary and the positions dashboard; the hedge links are the ones saved from the link map.
  const rows = rowsOf(loaded, predictionList, readLinks(demo))
  const summary = summaryOf(rows, view, history, now)
  // Nothing has answered yet and a ticked wallet is still loading: skeletons instead of dashes.
  const pending = !demo && loaded.length === 0 && selected.some((s) => !portfolios[key(s.address)])
  const showDashboard = !(view.complete && isEmpty)
  const nameOf = (address: string, i: number) => watchlist[i]?.label ?? names[key(address)]?.name ?? `Wallet ${i + 1}`
  const findings = useMemo(() => analysePortfolio(items, loaded, loadPermissions().driftPct).findings, [items, loaded])
  const coins = [...new Set(items.map((i) => i.coin))]
  const hasContent = demo || (watchlist.length > 0 && selected.length > 0)
  const counted = watchlist.filter((w) => w.included).length

  const overview = (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        {showDashboard && <PortfolioHero summary={summary} pending={pending} updatedAt={updatedAt} />}
        <PortfolioView
          p={view}
          history={history}
          range={range}
          onRange={setRange}
          source={source}
          showChip={showChip}
          updatedAt={updatedAt}
          loading={loading}
        />
        <Breakdown items={items} predictions={predictionList} />
        <div className="grid gap-5 lg:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
          <TopGroups groups={groupLegs(view.positions, view.balances, view.markets)} />
          <Movers movers={movers(items, view.markets)} />
        </div>
        {loaded.length > 0 && <AnalysePanel items={items} list={loaded} demo={demo} />}
      </div>
      <div className="min-w-0 space-y-5">
        {items.length > 0 && <Insights findings={findings} />}
        <NewsColumn coins={coins} />
      </div>
    </div>
  )
  const account =
    view.accountValue !== null && view.totalMarginUsed !== null && view.complete
      ? { accountValue: view.accountValue, totalMarginUsed: view.totalMarginUsed }
      : null
  const positionsTab = showDashboard ? (
    <div className="space-y-4">
      <PortfolioHero summary={summary} pending={pending} updatedAt={updatedAt} />
      <PortfolioDashboard
        rows={rows}
        view={view}
        history={history}
        range={range}
        predictionsFailed={predictionsFailed}
        names={Object.fromEntries(watchlist.map((w, i) => [key(w.address), nameOf(w.address, i)]))}
        hedge={account && { account, source, scope: demo ? "demo" : liveScope, onDraftEvent }}
      />
    </div>
  ) : (
    <p>No perp positions or spot balances in these wallets.</p>
  )

  return (
    <main className="min-w-0 flex-1 space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-accent/60 to-accent/10 text-lg" aria-hidden="true">
          ◎
        </span>
        <div className="min-w-0">
          <label className="sr-only" htmlFor="cluster-name">
            Cluster name
          </label>
          <input
            id="cluster-name"
            value={demo ? "Sample portfolio" : clusterName}
            readOnly={demo}
            maxLength={40}
            onChange={(e) => {
              setClusterName(e.target.value)
              localStorage.setItem(clusterNameKey(), e.target.value)
            }}
            className="w-56 max-w-full rounded-md border border-transparent bg-transparent px-1 text-lg font-semibold outline-none hover:border-raised focus-visible:border-ring"
            data-testid="cluster-name"
          />
          <button
            type="button"
            onClick={() => setWalletsOpen((o) => !o)}
            aria-expanded={walletsOpen}
            className="flex items-center gap-1.5 px-1 text-sm text-muted-foreground hover:text-foreground"
            data-testid="wallets-toggle"
          >
            <Wallet className="size-3.5" aria-hidden="true" />
            {demo ? "1 wallet" : `${watchlist.length} ${watchlist.length === 1 ? "wallet" : "wallets"} · ${counted} counted`}
            <ChevronDown className={`size-3.5 transition-transform ${walletsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </div>
        <span className="rounded-full bg-raised px-2.5 py-0.5 text-xs text-muted-foreground">Watch-only</span>
        {agentEns && (
          <span className="ml-auto flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="agent-ens" title="Midbook agent ENS name">
            <Avatar url={agentEns.avatar} />
            Midbook · {agentEns.name}
          </span>
        )}
        {signals && !signals.signalsOpen && (
          <button
            type="button"
            onClick={signals.openSignals}
            aria-label="Open signals: News and Polymarket"
            className={`hidden h-8 items-center gap-1.5 rounded-full border border-hairline px-3 text-body text-muted-foreground outline-none transition-colors hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent md:inline-flex ${agentEns ? "" : "ml-auto"}`}
            data-testid="signals-toggle"
          >
            <Newspaper className="size-4 text-accent" aria-hidden="true" />
            Signals
          </button>
        )}
      </header>
      <h1 className="sr-only">Portfolio</h1>
      {!demo && isDemoList(watchlist) && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm" data-testid="demo-wallet-banner">
          <span className="rounded-full bg-accent/20 px-2 py-0.5 text-xs font-medium text-accent">Demo wallet</span>
          <span className="min-w-0 flex-1 text-muted-foreground">A public Hyperliquid trader's book, live and read-only. Link yours to see your own.</span>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setWalletsOpen(true)
              requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[aria-label='Wallet address']")?.focus())
            }}
            data-testid="link-your-wallet"
          >
            Link your wallet
          </Button>
        </div>
      )}

      {(walletsOpen || (!demo && watchlist.length === 0)) && !demo && (
        <section className="max-w-xl space-y-3 rounded-2xl border border-raised bg-panel/50 p-4" aria-label="Wallets" data-testid="wallets-panel">
          <form onSubmit={(e) => void submit(e)} className="flex gap-2">
            <Input
              aria-label="Wallet address"
              placeholder="Add a wallet: 0x… or name.eth"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                setFormError(null)
              }}
              spellCheck={false}
            />
            <Button type="submit" disabled={resolving}>
              {resolving ? "Resolving…" : "Add"}
            </Button>
          </form>
          {error && <ErrorAlert message={error} />}
          {!demo && watchlist.length === 0 && <p className="text-sm text-muted-foreground">Add a wallet to see its positions across Hyperliquid and Polymarket. Watch-only: no keys, no signing.</p>}
          {watchlist.length > 0 && (
            <ul className="space-y-1" aria-label="Watchlist">
              {watchlist.map((e, i) => {
                const k = key(e.address)
                const name = nameOf(e.address, i)
                const errors = [...new Set([portfolios[k]?.error, histories[k]?.error].filter((x): x is string => !!x))]
                return (
                  <li key={k} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Checkbox aria-label={`Include ${name}`} checked={e.included} onCheckedChange={(c) => setWatchlist((l) => setIncluded(l, e.address, c === true))} />
                      <Avatar url={names[k]?.avatar} />
                      <span className="text-sm" data-testid="address-row">
                        {name}
                      </span>
                      {!portfolios[k] && <span className="text-sm text-muted-foreground">Loading…</span>}
                      <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label={`Remove ${name}`} onClick={() => remove(e.address)}>
                        <X aria-hidden="true" />
                      </Button>
                    </div>
                    {errors.length > 0 && (
                      <p role="alert" className="text-sm text-destructive">
                        {name}: {errors.join("; ")}{" "}
                        <button type="button" className="underline" onClick={() => retry(e.address)}>
                          Retry
                        </button>
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-raised [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Portfolio sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
            className={`-mb-px shrink-0 border-b-2 px-3 pb-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 sm:text-base ${tab === t.id ? "border-accent font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            data-testid={`tab-${t.id}`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "activity" ? (
        <AuditLog />
      ) : !hasContent ? (
        <p className="text-muted-foreground">{watchlist.length === 0 ? "No wallets yet." : "Tick a wallet to include it in the portfolio."}</p>
      ) : tab === "overview" ? (
        overview
      ) : tab === "positions" ? (
        positionsTab
      ) : (
        <Suspense fallback={<div className="h-[calc(100svh-168px)] min-h-[560px] animate-pulse rounded-xl bg-raised/30" />}>
          <LinkMap items={items} list={loaded} demo={demo} names={Object.fromEntries(watchlist.map((w, i) => [key(w.address), nameOf(w.address, i)]))} />
        </Suspense>
      )}
    </main>
  )
}

// A small avatar. If the image fails to load it is dropped and the name stays.
function Avatar({ url }: { url?: string | null }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return null
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      className="size-5 rounded-full object-cover"
      data-testid="ens-avatar"
      onError={() => setFailed(true)}
    />
  )
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive" className="max-w-xl">
      <AlertTitle>Error</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
