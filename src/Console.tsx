import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router"
import { PanelLeft, X } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AuditLog } from "@/AuditLog"
import { Badge } from "@/components/ui/badge"
import { HedgeGroups } from "@/HedgeGroups"
import { postDraftEvent } from "@/lib/audit/postEvent"
import type { OnDraftEvent } from "@/lib/draft"
import { DATA_SOURCE_LABEL, DEMO_PORTFOLIO, type DataSource } from "@/lib/demo"
import { dash, signedUsd, size } from "@/lib/format"
import { aggregatePortfolios, type AggregatedPortfolio } from "@/lib/aggregate"
import { formatPrice, formatUsd, groupLegs } from "@/lib/hedge"
import { ADDRESS_RE, fetchPortfolio, type Portfolio } from "@/lib/hyperliquid"
import {
  addAddress,
  INVALID_ADDRESS,
  parseWatchlist,
  removeAddress,
  setIncluded,
  STORAGE_KEY,
  type WatchEntry,
} from "@/lib/watchlist"

type Result = { portfolio: Portfolio } | { error: string }

const money = (v: string | null) => (v === null ? dash : formatUsd(Number(v)))
const signedMoney = (v: string) => signedUsd(Number(v))
const price = (v: string | null) => (v === null ? dash : formatPrice(Number(v)))
const key = (address: string) => address.toLowerCase()

const without = (r: Record<string, Result>, k: string) => Object.fromEntries(Object.entries(r).filter(([x]) => x !== k))

const DEMO_VIEW = aggregatePortfolios([{ address: "demo", portfolio: DEMO_PORTFOLIO }])

function initialWatchlist(paramAddress: string): WatchEntry[] {
  const saved = parseWatchlist(localStorage.getItem(STORAGE_KEY))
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
      fetchPortfolio(address, new AbortController().signal)
        .then(
          (portfolio): Result => ({ portfolio }),
          (e: unknown): Result => ({ error: e instanceof Error ? e.message : String(e) }),
        )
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
      return { address: e.address, portfolio: r && "portfolio" in r ? r.portfolio : null }
    })
  const view = demo ? DEMO_VIEW : aggregatePortfolios(selected)
  const isEmpty = view.positions.length === 0 && view.balances.length === 0
  const showBadge = view.contributing.length > 0 && !isEmpty
  const liveScope = selected
    .map((e) => key(e.address))
    .sort()
    .join(",")
  const source: DataSource = demo ? "demo" : "live"

  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-56 items-start gap-2 border-r p-4 md:flex">
        <PanelLeft aria-hidden="true" className="mt-1 size-4" />
        <span>Sidebar</span>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-medium">Portfolio</h1>
          {showBadge && (
            <Badge
              variant={source === "demo" ? "secondary" : "default"}
              className={source === "demo" ? "bg-amber-100 text-amber-900" : "bg-green-600 text-white"}
              data-testid="data-source-badge"
            >
              {DATA_SOURCE_LABEL[source]}
            </Badge>
          )}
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
          <PortfolioView p={DEMO_VIEW} source="demo" scope="demo" onDraftEvent={onDraftEvent} />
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
                      <span className="font-mono text-sm break-all">{e.address}</span>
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
                    {r && "error" in r && (
                      <p role="alert" className="text-sm text-destructive">
                        {e.address.slice(0, 6)}…{e.address.slice(-4)}: {r.error}{" "}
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
              <PortfolioView p={view} source="live" scope={liveScope} onDraftEvent={onDraftEvent} />
            )}
          </>
        )}
        <AuditLog />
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

function PortfolioView({
  p,
  source,
  scope,
  onDraftEvent,
}: {
  p: AggregatedPortfolio
  source: DataSource
  scope: string
  onDraftEvent?: OnDraftEvent
}) {
  const lastUpdated = p.fetchedAt === null ? dash : new Date(p.fetchedAt).toLocaleTimeString("en-GB")
  const account =
    p.accountValue !== null && p.totalMarginUsed !== null
      ? { accountValue: p.accountValue, totalMarginUsed: p.totalMarginUsed }
      : null
  const isEmpty = p.positions.length === 0 && p.balances.length === 0
  if (p.complete && isEmpty) return <p>No perp positions or spot balances for the selected addresses.</p>
  return (
    <div className="space-y-8">
      <dl className="flex flex-wrap gap-10">
        <Stat label="Account value" value={money(p.accountValue)} />
        <Stat label="Margin used" value={money(p.totalMarginUsed)} />
        <Stat label="Withdrawable" value={money(p.withdrawable)} />
      </dl>
      {!p.complete && (
        <p className="text-sm text-muted-foreground" data-testid="partial-note">
          Totals show {dash} until every ticked address has loaded ({p.contributing.length} of{" "}
          {p.contributing.length + p.missing.length} loaded).
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Last updated <span data-testid="last-updated">{lastUpdated}</span>
      </p>

      {account && p.complete && (
        <HedgeGroups
          key={scope}
          groups={groupLegs(p.positions, p.balances, p.markets)}
          account={account}
          source={source}
          scope={scope}
          onDraftEvent={onDraftEvent ?? ((e) => void postDraftEvent(e, source === "demo" ? "demo" : "live"))}
        />
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Perp positions</h2>
        {p.positions.length === 0 ? (
          <p className="text-muted-foreground">No perp positions.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Coin</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead className="text-right">Entry</TableHead>
                <TableHead className="text-right">Position value</TableHead>
                <TableHead className="text-right">Unrealized PnL</TableHead>
                <TableHead className="text-right">Leverage</TableHead>
                <TableHead className="text-right">Liq. price</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.positions.map((x) => (
                <TableRow key={x.coin}>
                  <TableCell>{x.coin}</TableCell>
                  <TableCell className="text-right">{size(Number(x.szi))}</TableCell>
                  <TableCell className="text-right">{price(x.entryPx)}</TableCell>
                  <TableCell className="text-right">{money(x.positionValue)}</TableCell>
                  <TableCell className="text-right">{signedMoney(x.unrealizedPnl)}</TableCell>
                  <TableCell className="text-right">
                    {x.leverage ? `${x.leverage.value}x ${x.leverage.type}` : dash}
                  </TableCell>
                  <TableCell className="text-right">{price(x.liquidationPx)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Spot balances</h2>
        {p.balances.length === 0 ? (
          <p className="text-muted-foreground">No spot balances.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Coin</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Hold</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.balances.map((b) => (
                <TableRow key={b.coin}>
                  <TableCell>{b.coin}</TableCell>
                  <TableCell className="text-right">{size(Number(b.total))}</TableCell>
                  <TableCell className="text-right">{size(Number(b.hold))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-medium" data-testid={`stat-${label.toLowerCase().replace(/ /g, "-")}`}>
        {value}
      </dd>
    </div>
  )
}
