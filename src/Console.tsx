import { useEffect, useState, type FormEvent } from "react"
import { useSearchParams } from "react-router"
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
import { HedgeGroups } from "@/HedgeGroups"
import { formatPrice, formatUsd, groupLegs } from "@/lib/hedge"
import {
  ADDRESS_RE,
  fetchPortfolio,
  type Portfolio,
} from "@/lib/hyperliquid"

type Result = { address: string; portfolio: Portfolio } | { address: string; error: string }

const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 })

const money = (v: string) => formatUsd(Number(v))
const signedMoney = (v: string) => (Number(v) > 0 ? "+" : "") + money(v)
const price = (v: string | null) => (v === null ? "—" : formatPrice(Number(v)))

export function Console() {
  const [params, setParams] = useSearchParams()
  const address = params.get("address") ?? ""
  const [draft, setDraft] = useState(address)
  const [result, setResult] = useState<Result | null>(null)

  const valid = ADDRESS_RE.test(address)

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

  return (
    <div className="flex min-h-svh">
      <aside className="flex w-56 items-start gap-2 border-r p-4">
        <PanelLeft aria-hidden="true" className="mt-1 size-4" />
        <span>Sidebar</span>
      </aside>
      <main className="flex-1 space-y-6 p-6">
        <h1 className="text-2xl font-medium">Portfolio</h1>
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
        {!address ? (
          <p className="text-muted-foreground">
            Paste a Hyperliquid wallet address to see its read-only portfolio.
          </p>
        ) : !valid ? (
          <ErrorAlert message="Invalid address. Expected 0x followed by 40 hex characters." />
        ) : !current ? (
          <p role="status">Loading…</p>
        ) : "error" in current ? (
          <ErrorAlert message={current.error} />
        ) : (
          <PortfolioView p={current.portfolio} />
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

function PortfolioView({ p }: { p: Portfolio }) {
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

      <HedgeGroups groups={groupLegs(p.positions, p.balances, p.markets)} />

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
                  <TableCell className="text-right">{num.format(Number(x.szi))}</TableCell>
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
                  <TableCell className="text-right">{num.format(Number(b.total))}</TableCell>
                  <TableCell className="text-right">{num.format(Number(b.hold))}</TableCell>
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
