import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Link, useOutletContext, useSearchParams } from "react-router"
import { Newspaper } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditLog } from "@/AuditLog"
import type { SignalsContext } from "@/ConsoleLayout"
import { PortfolioView } from "@/PortfolioView"
import type { OnDraftEvent } from "@/lib/draft"
import { DEMO_PORTFOLIO, demoHistory, type DataSource } from "@/lib/demo"
import { aggregatePortfolios } from "@/lib/aggregate"
import { fetchAgentEns, fetchEnsAddress, fetchEnsIdentity, type EnsIdentity } from "@/lib/ens"
import { aggregateHistories, pickHistory, RANGE_WIDTH, type History, type Range } from "@/lib/history"
import { ADDRESS_RE, fetchPortfolio, type Portfolio } from "@/lib/hyperliquid"
import { getWallet, subscribeWallet } from "@/lib/wallet"
import { cachedHistories, loadHistory } from "@/lib/historyCache"
import {
  addAddress,
  hideDemos,
  initialList,
  isDemoAddress,
  setLabel,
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
import { BrandMark } from "@/BrandMark"
import { PortfolioHero } from "@/PortfolioHero"
import { AddWalletForm, AvatarStack, WalletBadge, WalletSwitcher, type SwitcherRow } from "@/WalletSwitcher"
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
  if (!added.ok) return saved
  return isDemoList(saved) ? [...hideDemos(saved), ...added.list.slice(saved.length)] : added.list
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
  const [switcherOpen, setSwitcherOpen] = useState(false)
  // Opened from "Add your wallet": the address input takes focus.
  const [focusAdd, setFocusAdd] = useState(false)
  const openSwitcher = (add: boolean) => {
    setFocusAdd(add)
    setSwitcherOpen(true)
  }
  const wallet = useSyncExternalStore(subscribeWallet, getWallet)
  // A toast with Undo (6s): demo wallets hidden, a wallet removed.
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null)
  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 6000)
    return () => window.clearTimeout(id)
  }, [toast])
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

  async function submit() {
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
    let list = label ? added.list.map((x) => (x.address === next ? { ...x, label } : x)) : added.list
    // The first wallet of your own stops the demo wallets counting. They stay in the list, and Undo ticks them again.
    if (isDemoList(watchlist) && !isDemoAddress(next)) {
      const counted = new Set(watchlist.filter((x) => x.included).map((x) => x.address))
      list = hideDemos(list)
      setToast({ text: "Demo wallets hidden from totals", undo: () => setWatchlist((l) => l.map((x) => (counted.has(x.address) ? { ...x, included: true } : x))) })
    }
    setWatchlist(list)
    setDraft("")
    setSwitcherOpen(false)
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
    const at = watchlist.findIndex((e) => key(e.address) === key(address))
    const was = watchlist[at]
    const name = nameOf(address, at)
    setToast({ text: `Removed ${name}`, undo: () => setWatchlist((l) => (l.some((e) => key(e.address) === key(address)) ? l : [...l.slice(0, at), was, ...l.slice(at)])) })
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
  // Totals come from the wallets that have answered: a slow or failed one never blanks the page (see the Partial chip).
  const answered = selected.filter((s) => s.portfolio !== null)
  const view = demo ? DEMO_VIEW : aggregatePortfolios(answered)
  const history = demo ? DEMO_HISTORY : aggregateHistories(answered.map((s) => s.history))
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
  const nameFor = (address: string) => nameOf(address, watchlist.findIndex((e) => key(e.address) === key(address)))
  const nameMap = Object.fromEntries(watchlist.map((w, i) => [key(w.address), nameOf(w.address, i)]))
  const findings = useMemo(() => analysePortfolio(items, loaded, loadPermissions().driftPct).findings, [items, loaded])
  const coins = [...new Set(items.map((i) => i.coin))]
  const hasContent = demo || (watchlist.length > 0 && selected.length > 0)
  const counted = watchlist.filter((w) => w.included).length
  const partial =
    !demo && answered.length > 0 && answered.length < selected.length
      ? {
          loaded: answered.length,
          counted: selected.length,
          waiting: selected.filter((s) => !s.portfolio).map((s) => nameFor(s.address)),
          loading: selected.some((s) => !portfolios[key(s.address)]),
        }
      : null
  // One entry per ticked wallet whose Hyperliquid read failed. The raw text stays in the details.
  const failures = demo
    ? []
    : selected.flatMap((s) => {
        const k = key(s.address)
        const raw = [...new Set([portfolios[k]?.error, histories[k]?.error].filter((x): x is string => !!x))]
        return raw.length > 0 ? [{ address: s.address, name: nameFor(s.address), raw: raw.join("; ") }] : []
      })
  const [showFailures, setShowFailures] = useState(false)
  const signedCounted = !!wallet && watchlist.some((e) => e.included && key(e.address) === key(wallet.address))
  const switcherRows: SwitcherRow[] = demo
    ? [{ address: "demo", name: "Demo wallet", included: true, signed: false, venues: [{ id: "hyperliquid", status: "ok" }], demo: true }]
    : watchlist.map((e, i) => {
        const k = key(e.address)
        const p = portfolios[k]
        const m = predictions[k]
        return {
          address: e.address,
          name: nameOf(e.address, i),
          included: e.included,
          signed: !!wallet && key(wallet.address) === k,
          avatar: names[k]?.avatar,
          venues: [
            { id: "hyperliquid" as const, status: !p ? ("loading" as const) : p.error ? ("failed" as const) : ("ok" as const) },
            ...(m && (m.failed || m.list.length > 0) ? [{ id: "polymarket" as const, status: m.failed ? ("failed" as const) : ("ok" as const) }] : []),
          ],
        }
      })
  const addForm = (autoFocus: boolean) => (
    <AddWalletForm
      draft={draft}
      onDraft={(v) => {
        setDraft(v)
        setFormError(null)
      }}
      error={error}
      resolving={resolving}
      onSubmit={() => void submit()}
      autoFocus={autoFocus}
    />
  )

  const overview = (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        {showDashboard && <PortfolioHero summary={summary} pending={pending} updatedAt={updatedAt} partial={partial} />}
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
      <PortfolioHero summary={summary} pending={pending} updatedAt={updatedAt} partial={partial} />
      <PortfolioDashboard
        rows={rows}
        view={view}
        history={history}
        range={range}
        predictionsFailed={predictionsFailed}
        names={nameMap}
        hedge={account && { account, source, scope: demo ? "demo" : liveScope, onDraftEvent }}
      />
    </div>
  ) : (
    <p>No perp positions or spot balances in these wallets.</p>
  )

  return (
    <main className="min-w-0 flex-1 space-y-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {(demo || watchlist.length > 0) && (
          <AvatarStack wallets={demo ? [{ address: "demo" }] : watchlist.map((e) => ({ address: e.address, avatar: names[key(e.address)]?.avatar }))} />
        )}
        <div className="min-w-0">
          <label className="sr-only" htmlFor="cluster-name">
            Cluster name
          </label>
          <input
            id="cluster-name"
            value={demo ? "Demo portfolio" : clusterName}
            readOnly={demo}
            maxLength={40}
            onChange={(e) => {
              setClusterName(e.target.value)
              localStorage.setItem(clusterNameKey(), e.target.value)
            }}
            className="w-56 max-w-full rounded-md border border-transparent bg-transparent px-1 text-lg font-semibold outline-none hover:border-raised focus-visible:border-ring"
            data-testid="cluster-name"
          />
        </div>
        <div className="flex basis-full items-center gap-2 md:basis-auto">
          {(demo || watchlist.length > 0) && (
            <WalletSwitcher
              rows={switcherRows}
              counted={demo ? 1 : counted}
              demo={demo}
              open={switcherOpen}
              onOpenChange={(o) => (o ? openSwitcher(false) : setSwitcherOpen(false))}
              focusAdd={focusAdd}
              form={addForm(focusAdd)}
              onToggle={(address, included) => setWatchlist((l) => setIncluded(l, address, included))}
              onRename={(address, label) => setWatchlist((l) => setLabel(l, address, label))}
              onRemove={remove}
              onRetry={retry}
            />
          )}
          {signedCounted ? <WalletBadge signed label="1 signed in" /> : <WalletBadge signed={false} />}
        </div>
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
      {(demo || (isDemoList(watchlist) && !watchlist.some((e) => e.included && !isDemoAddress(e.address)))) && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#6E8BFF]/40 bg-[#6E8BFF]/10 px-4 py-3 text-sm lg:min-h-12 lg:flex-row lg:items-center" data-testid="demo-wallet-banner">
          <span className="w-fit rounded-full bg-[#6E8BFF]/20 px-2 py-0.5 text-xs font-medium text-[#6E8BFF]">Demo</span>
          <span className="min-w-0 flex-1 text-[#8B99AE]">You're viewing a demo book. Add your wallet to see your own.</span>
          <Button
            type="button"
            size="sm"
            className="max-lg:h-10 max-lg:w-full"
            onClick={() => {
              if (demo)
                setParams((p) => {
                  const n = new URLSearchParams(p)
                  n.delete("demo")
                  return n
                })
              openSwitcher(true)
            }}
            data-testid="link-your-wallet"
          >
            Add your wallet
          </Button>
        </div>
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

      {failures.length > 0 && (
        <div className="space-y-1.5" data-testid="status-strip" role="status">
          {failures.length > 1 && !showFailures ? (
            <p className="flex min-h-9 items-center gap-2 rounded-lg border border-[#18253A] bg-[#111B2B] px-3 text-sm">
              <BrandMark id="hyperliquid" className="size-4 rounded-md" />
              {failures.length} sources didn't answer ·
              <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => setShowFailures(true)}>
                Show
              </button>
            </p>
          ) : (
            failures.map((f) => (
              <p key={f.address} title={f.raw} className="flex min-h-9 flex-wrap items-center gap-x-2 rounded-lg border border-[#18253A] bg-[#111B2B] px-3 text-sm">
                <BrandMark id="hyperliquid" className="size-4 rounded-md" />
                <span className="min-w-0 flex-1">Hyperliquid didn't answer for {f.name}</span>
                <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => retry(f.address)}>
                  Retry
                </button>
                <details className="basis-full pb-1.5 text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Details</summary>
                  {f.raw}
                </details>
              </p>
            ))
          )}
        </div>
      )}

      {tab === "activity" ? (
        <AuditLog />
      ) : watchlist.length === 0 && !demo ? (
        <section className="max-w-xl space-y-3" aria-label="Add a wallet" data-testid="wallets-empty">
          <p className="text-muted-foreground">Add a wallet to see its positions across Hyperliquid and Polymarket. Watch-only: no keys, no signing.</p>
          {addForm(true)}
          <Link to="/app/portfolio?demo=1" className="inline-block text-sm text-accent underline-offset-4 hover:underline" data-testid="view-demo">
            View demo
          </Link>
        </section>
      ) : !hasContent ? (
        <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
          <p>Tick a wallet to count it.</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => openSwitcher(false)}>
            Open wallets
          </Button>
        </div>
      ) : tab === "overview" ? (
        overview
      ) : tab === "positions" ? (
        positionsTab
      ) : (
        <Suspense fallback={<div className="h-[calc(100svh-168px)] min-h-[560px] animate-pulse rounded-xl bg-raised/30" />}>
          <LinkMap items={items} list={loaded} demo={demo} names={nameMap} />
        </Suspense>
      )}
      {toast && (
        <div aria-live="polite" role="status" className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#18253A] bg-[#111B2B] px-4 py-2.5 text-sm shadow-[0_16px_48px_rgb(0_0_0/0.45)]" data-testid="toast">
          {toast.text}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="text-accent underline-offset-4 hover:underline"
            onClick={() => {
              toast.undo()
              setToast(null)
            }}
          >
            Undo
          </button>
        </div>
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
