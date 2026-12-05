import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router"
import { X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { AuditLog } from "@/AuditLog"
import { PortfolioView } from "@/PortfolioView"
import type { OnDraftEvent } from "@/lib/draft"
import { DEMO_PORTFOLIO, demoHistory, type DataSource } from "@/lib/demo"
import { aggregatePortfolios } from "@/lib/aggregate"
import { displayName, fetchAgentEns, fetchEnsAddress, fetchEnsIdentity, type EnsIdentity } from "@/lib/ens"
import { shortAddress } from "@/lib/format"
import { aggregateHistories, pickHistory, RANGE_WIDTH, type History, type Range } from "@/lib/history"
import { ADDRESS_RE, fetchHistory, fetchPortfolio, type Portfolio } from "@/lib/hyperliquid"
import {
  addAddress,
  INVALID_ADDRESS,
  parseWatchlist,
  clusterNameKey,
  removeAddress,
  setIncluded,
  watchlistKey,
  type WatchEntry,
} from "@/lib/watchlist"
import { PortfolioOverview } from "@/PortfolioOverview"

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
  const saved = parseWatchlist(localStorage.getItem(watchlistKey()))
  if (!ADDRESS_RE.test(paramAddress)) return saved
  const added = addAddress(saved, paramAddress)
  return added.ok ? added.list : saved
}

export function Console({ onDraftEvent }: { onDraftEvent?: OnDraftEvent }) {
  const [params, setParams] = useSearchParams()
  const paramAddress = params.get("address") ?? ""
  const demo = !paramAddress && params.get("demo") === "1"
  const [draft, setDraft] = useState(paramAddress)
  const [formError, setFormError] = useState<string | null>(null)
  const [watchlist, setWatchlist] = useState(() => initialWatchlist(paramAddress))
  const [clusterName, setClusterName] = useState(() => localStorage.getItem(clusterNameKey()) || "My cluster")
  const [resolving, setResolving] = useState(false)
  const [range, setRange] = useState<Range>("30D")
  // "Today" for the history windows is fixed when the console opens, so a render and a fetch always agree on
  // which days a range means. Reload to roll over midnight.
  const [now] = useState(Date.now)
  const [portfolios, setPortfolios] = useState<Record<string, Loaded>>({})
  const [histories, setHistories] = useState<Record<string, Hist>>({})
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
      fetchHistory(address, ctrl.signal, range, now).then(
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
    setParams({ address: next })
  }

  function forget(address: string) {
    const k = key(address)
    cancel(`p:${k}`)
    cancel(`h:${k}`)
    setPortfolios((prev) => without(prev, k))
    setHistories((prev) => without(prev, k))
  }

  function remove(address: string) {
    setWatchlist((l) => removeAddress(l, address))
    forget(address)
    if (key(paramAddress) === key(address)) setParams({})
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
  const portfolioView = (
    <>
      {loaded.length > 0 && <PortfolioOverview list={loaded} demo={demo} />}
      <PortfolioView
      p={view}
      history={history}
      range={range}
      onRange={setRange}
      source={source}
      showChip={showChip}
      updatedAt={updatedAt}
      loading={loading}
      scope={demo ? "demo" : liveScope}
      onDraftEvent={onDraftEvent}
    />
    </>
  )

  return (
    <main className="min-w-0 flex-1 space-y-6 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-medium">Portfolio</h1>
        {agentEns && (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="agent-ens" title="Midbook agent ENS name">
            <Avatar url={agentEns.avatar} />
            Midbook · {agentEns.name}
          </span>
        )}
      </div>
      <div className="flex max-w-xl items-center gap-2">
        <label className="sr-only" htmlFor="cluster-name">
          Cluster name
        </label>
        <input
          id="cluster-name"
          value={clusterName}
          maxLength={40}
          onChange={(e) => {
            setClusterName(e.target.value)
            localStorage.setItem(clusterNameKey(), e.target.value)
          }}
          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 text-lg font-medium outline-none hover:border-raised focus-visible:border-ring"
          data-testid="cluster-name"
        />
        <span className="shrink-0 text-xs text-muted-foreground">
          {watchlist.filter((w) => w.included).length} of {watchlist.length} counted
        </span>
      </div>
      <form onSubmit={(e) => void submit(e)} className="flex max-w-xl gap-2">
        <Input
          aria-label="Wallet address"
          placeholder="0x… or name.eth (EVM, Hyperliquid)"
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
      {demo ? (
        portfolioView
      ) : watchlist.length === 0 ? (
        <div className="space-y-2">
          <p className="text-muted-foreground">Paste a Hyperliquid address to see your PnL.</p>
          <Link to="/app/portfolio?demo=1" className="underline">
            Try demo data
          </Link>
        </div>
      ) : (
        <>
          <ul className="max-w-xl space-y-1" aria-label="Watchlist">
            {watchlist.map((e) => {
              const k = key(e.address)
              const errors = [...new Set([portfolios[k]?.error, histories[k]?.error].filter((x): x is string => !!x))]
              return (
                <li key={key(e.address)} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      aria-label={`Include ${e.address}`}
                      checked={e.included}
                      onCheckedChange={(c) => setWatchlist((l) => setIncluded(l, e.address, c === true))}
                    />
                    <Avatar url={names[k]?.avatar} />
                    <span className="font-mono text-sm" title={e.address} data-testid="address-row">
                      {e.label ?? displayName(e.address, names[k], shortAddress)}
                    </span>
                    {!portfolios[k] && <span className="text-sm text-muted-foreground">Loading…</span>}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="ml-auto"
                      aria-label={`Remove ${e.address}`}
                      onClick={() => remove(e.address)}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </div>
                  {errors.length > 0 && (
                    <p role="alert" className="text-sm text-destructive">
                      {shortAddress(e.address)}: {errors.join("; ")}{" "}
                      <button type="button" className="underline" onClick={() => retry(e.address)}>
                        Retry
                      </button>
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
          {selected.length === 0 ? (
            <p className="text-muted-foreground">Tick an address to include it in the portfolio.</p>
          ) : (
            portfolioView
          )}
        </>
      )}
      <AuditLog />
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
