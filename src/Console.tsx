import { useEffect, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router"
import { PanelLeft } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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
import { formatPrice, formatUsd, groupLegs } from "@/lib/hedge"
import {
  ADDRESS_RE,
  fetchPortfolio,
  type Portfolio,
} from "@/lib/hyperliquid"

type Result = { address: string; portfolio: Portfolio } | { address: string; error: string }

const money = (v: string) => formatUsd(Number(v))
const signedMoney = (v: string) => signedUsd(Number(v))
const price = (v: string | null) => (v === null ? dash : formatPrice(Number(v)))

export function Console({ onDraftEvent }: { onDraftEvent?: OnDraftEvent }) {
  const [params, setParams] = useSearchParams()
  const address = params.get("address") ?? ""
  const [draft, setDraft] = useState(address)
  const [result, setResult] = useState<Result | null>(null)

  const valid = ADDRESS_RE.test(address)
  const demo = !address && params.get("demo") === "1"

  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    fetchPortfolio(address, controller.signal).then(
      (portfolio) => setResult({ address, portfolio }),
      (e: unknown) => {
        if (controller.signal.aborted) return
        setResult({ address, error: e instanceof Error ? e.message : String(e) })
      },
    )
    return () => controller.abort()
  }, [address, valid])

  function submit(e: FormEvent) {
    e.preventDefault()
    const next = draft.trim()
    setParams(next ? { address: next } : {})
  }

  const current = result?.address === address ? result : null
  const view: { portfolio: Portfolio; source: DataSource } | null = demo
    ? { portfolio: DEMO_PORTFOLIO, source: "demo" }
    : current && "portfolio" in current
      ? { portfolio: current.portfolio, source: "live" }
      : null
  const isEmpty = view !== null && view.portfolio.positions.length === 0 && view.portfolio.balances.length === 0

  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-56 items-start gap-2 border-r p-4 md:flex">
        <PanelLeft aria-hidden="true" className="mt-1 size-4" />
        <span>Sidebar</span>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-medium">Portfolio</h1>
          {view && !isEmpty && (
            <Badge
              variant={view.source === "demo" ? "secondary" : "default"}
              className={view.source === "demo" ? "bg-amber-100 text-amber-900" : "bg-green-600 text-white"}
              data-testid="data-source-badge"
            >
              {DATA_SOURCE_LABEL[view.source]}
            </Badge>
          )}
        </div>
        <form onSubmit={submit} className="flex max-w-xl gap-2">
          <Input
            aria-label="Wallet address"
            placeholder="0x…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
          />
          <Button type="submit">Load</Button>
        </form>
        {demo ? (
          <PortfolioView p={DEMO_PORTFOLIO} source="demo" scope="demo" onDraftEvent={onDraftEvent} />
        ) : !address ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">
              Paste a Hyperliquid wallet address to see its read-only portfolio.
            </p>
            <Link to="/app?demo=1" className="underline">
              Try demo data
            </Link>
          </div>
        ) : !valid ? (
          <ErrorAlert message="Invalid address. Expected 0x followed by 40 hex characters." />
        ) : !current ? (
          <p role="status">Loading…</p>
        ) : "error" in current ? (
          <ErrorAlert message={current.error} />
        ) : (
          <PortfolioView p={current.portfolio} source="live" scope={address} onDraftEvent={onDraftEvent} />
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
  p: Portfolio
  source: DataSource
  scope: string
  onDraftEvent?: OnDraftEvent
}) {
  if (p.positions.length === 0 && p.balances.length === 0) {
    return <p>No perp positions or spot balances for this address.</p>
  }
  const lastUpdated = new Date(p.fetchedAt).toLocaleTimeString("en-GB")
  return (
    <div className="space-y-8">
      <dl className="flex flex-wrap gap-10">
        <Stat label="Account value" value={money(p.accountValue)} />
        <Stat label="Margin used" value={money(p.totalMarginUsed)} />
        <Stat label="Withdrawable" value={money(p.withdrawable)} />
      </dl>
      <p className="text-sm text-muted-foreground">
        Last updated <span data-testid="last-updated">{lastUpdated}</span>
      </p>

      <HedgeGroups
        key={scope}
        groups={groupLegs(p.positions, p.balances, p.markets)}
        account={p}
        source={source}
        scope={scope}
        onDraftEvent={onDraftEvent ?? ((e) => void postDraftEvent(e, source === "demo" ? "demo" : "live"))}
      />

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
                    {x.leverage.value}x {x.leverage.type}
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
      <dd className="text-2xl font-medium">{value}</dd>
    </div>
  )
}
