import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router"
import { PanelLeft, X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { PortfolioView } from "@/PortfolioView"
import { DEMO_PORTFOLIO, demoHistory, type DataSource } from "@/lib/demo"
import { aggregatePortfolios } from "@/lib/aggregate"
import { shortAddress } from "@/lib/format"
import { aggregateHistories, type History } from "@/lib/history"
import { ADDRESS_RE, fetchHistory, fetchPortfolio, type Portfolio } from "@/lib/hyperliquid"
import {
  addAddress,
  INVALID_ADDRESS,
  parseWatchlist,
  removeAddress,
  setIncluded,
  STORAGE_KEY,
  type WatchEntry,
} from "@/lib/watchlist"

// Portfolio and history load together per address but fail independently: a failed history never hides the
// positions, and it makes the Net PnL '—' for any selection that includes the address.
type Result = { portfolio: Portfolio | null; history: History | null; errors: string[] }

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const settle = <T,>(p: Promise<T>) =>
  p.then(
    (value) => ({ value, error: null as string | null }),
    (e: unknown) => ({ value: null as T | null, error: message(e) }),
  )
const key = (address: string) => address.toLowerCase()

const without = (r: Record<string, Result>, k: string) => Object.fromEntries(Object.entries(r).filter(([x]) => x !== k))

const DEMO_VIEW = aggregatePortfolios([{ address: "demo", portfolio: DEMO_PORTFOLIO }])
const DEMO_HISTORY = demoHistory()

function initialWatchlist(paramAddress: string): WatchEntry[] {
  const saved = parseWatchlist(localStorage.getItem(STORAGE_KEY))
  if (!ADDRESS_RE.test(paramAddress)) return saved
  const added = addAddress(saved, paramAddress)
  return added.ok ? added.list : saved
}

export function Console() {
  const [params, setParams] = useSearchParams()
  const paramAddress = params.get("address") ?? ""
  const demo = !paramAddress && params.get("demo") === "1"
  const [draft, setDraft] = useState(paramAddress)
  const [formError, setFormError] = useState<string | null>(null)
  const [watchlist, setWatchlist] = useState(() => initialWatchlist(paramAddress))
  const [results, setResults] = useState<Record<string, Result>>({})
  const inflight = useRef(new Set<string>())

  const paramInvalid = paramAddress !== "" && !ADDRESS_RE.test(paramAddress)
  const error = formError ?? (paramInvalid ? INVALID_ADDRESS : null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist))
  }, [watchlist])

  // The demo view never calls the info API. Portfolios are always fetched fresh, never read from storage.
  useEffect(() => {
    if (demo) return
    for (const { address } of watchlist) {
      const k = key(address)
      if (results[k] || inflight.current.has(k)) continue
      inflight.current.add(k)
      const signal = new AbortController().signal
      Promise.all([settle(fetchPortfolio(address, signal)), settle(fetchHistory(address, signal))])
        .then(([p, h]): Result => ({
          portfolio: p.value,
          history: h.value,
          errors: [...new Set([p.error, h.error].filter((e) => e !== null))],
        }))
        .then((r) => {
          inflight.current.delete(k)
          setResults((prev) => ({ ...prev, [k]: r }))
        })
    }
  }, [watchlist, results, demo])

  function submit(e: FormEvent) {
    e.preventDefault()
    const next = draft.trim()
    if (!next) return
    const added = addAddress(watchlist, next)
    if (!added.ok) return setFormError(added.error)
    setFormError(null)
    setWatchlist(added.list)
    setDraft("")
    setParams({ address: next })
  }

  function remove(address: string) {
    setWatchlist((l) => removeAddress(l, address))
    setResults((prev) => without(prev, key(address)))
    if (key(paramAddress) === key(address)) setParams({})
  }

  function retry(address: string) {
    setResults((prev) => without(prev, key(address)))
  }

  const selected = watchlist
    .filter((e) => e.included)
    .map((e) => {
      const r = results[key(e.address)]
      return { address: e.address, portfolio: r?.portfolio ?? null, history: r?.history ?? null }
    })
  const view = demo ? DEMO_VIEW : aggregatePortfolios(selected)
  const history = demo ? DEMO_HISTORY : aggregateHistories(selected.map((s) => s.history))
  const isEmpty = view.positions.length === 0 && view.balances.length === 0
  const showChip = view.contributing.length > 0 && !isEmpty
  const source: DataSource = demo ? "demo" : "live"
  const updatedAt = Math.max(view.fetchedAt ?? 0, history?.fetchedAt ?? 0) || null
  const portfolioView = (
    <PortfolioView p={view} history={history} source={source} showChip={showChip} updatedAt={updatedAt} />
  )

  return (
    <div className="dark flex min-h-svh bg-background text-foreground">
      <aside className="hidden w-56 items-start gap-2 border-r p-4 md:flex">
        <PanelLeft aria-hidden="true" className="mt-1 size-4" />
        <span>Sidebar</span>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-medium">Portfolio</h1>
        </div>
        <form onSubmit={submit} className="flex max-w-xl gap-2">
          <Input
            aria-label="Wallet address"
            placeholder="0x…"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              setFormError(null)
            }}
            spellCheck={false}
          />
          <Button type="submit">Add</Button>
        </form>
        {error && <ErrorAlert message={error} />}
        {demo ? (
          portfolioView
        ) : watchlist.length === 0 ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">Paste a Hyperliquid address to see your PnL.</p>
            <Link to="/app?demo=1" className="underline">
              Try demo data
            </Link>
          </div>
        ) : (
          <>
            <ul className="max-w-xl space-y-1" aria-label="Watchlist">
              {watchlist.map((e) => {
                const r = results[key(e.address)]
                return (
                  <li key={key(e.address)} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        aria-label={`Include ${e.address}`}
                        checked={e.included}
                        onCheckedChange={(c) => setWatchlist((l) => setIncluded(l, e.address, c === true))}
                      />
                      <span className="font-mono text-sm" title={e.address} data-testid="address-row">
                        {shortAddress(e.address)}
                      </span>
                      {!r && <span className="text-sm text-muted-foreground">Loading…</span>}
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
                    {r && r.errors.length > 0 && (
                      <p role="alert" className="text-sm text-destructive">
                        {shortAddress(e.address)}: {r.errors.join("; ")}{" "}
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
      </main>
    </div>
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
