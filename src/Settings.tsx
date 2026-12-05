import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import type { AuditResponse } from "@/lib/audit/client"
import { clearStored, getSessions, subscribeSessions } from "@/lib/chatStore"
import { fetchAgentEns, type EnsIdentity } from "@/lib/ens"
import { formatUsd } from "@/lib/hedge"
import { DEFAULT_POLICY_CONFIG } from "@/lib/policy/config"
import { PermissionsCard } from "@/PermissionsCard"
import { parseWatchlist, watchlistKey } from "@/lib/watchlist"

type Audit = { status: "loading" } | { status: "ok"; configured: boolean; topicId: string | null } | { status: "error" }

// Settings and account: what this browser stores and what this server has configured, stated honestly.
export function SettingsPage() {
  const [watchlist] = useState(() => parseWatchlist(localStorage.getItem(watchlistKey())))
  const sessions = useSyncExternalStore(subscribeSessions, getSessions)
  const [ens, setEns] = useState<EnsIdentity | null | undefined>(undefined)
  const [audit, setAudit] = useState<Audit>({ status: "loading" })
  const [confirm, setConfirm] = useState(false)

  useEffect(() => {
    let live = true
    void fetchAgentEns().then((a) => live && setEns(a))
    fetch("/api/audit")
      .then((r) => (r.ok ? (r.json() as Promise<AuditResponse>) : Promise.reject(new Error())))
      .then(
        (d) => live && setAudit({ status: "ok", configured: d.configured, topicId: d.topicId }),
        () => live && setAudit({ status: "error" }),
      )
    return () => {
      live = false
    }
  }, [])

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 md:px-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings and account</h1>
        <p className="text-muted-foreground">
          Sign in with a wallet from the sidebar, or stay in demo mode. Chats live in this browser only, kept per wallet, with no server account; Midbook holds no keys and no funds.
        </p>
      </header>

      <PermissionsCard />

      <Card title="Watchlist addresses">
        {watchlist.length === 0 ? (
          <p className="text-sm text-muted-foreground">No addresses yet.</p>
        ) : (
          <ul className="space-y-1 font-figure text-sm" data-testid="settings-watchlist">
            {watchlist.map((w) => (
              <li key={w.address} className="break-all">
                {w.address}
                {!w.included && <span className="text-muted-foreground"> (not ticked)</span>}
              </li>
            ))}
          </ul>
        )}
        <Link to="/app/portfolio" className="text-sm text-accent underline-offset-4 hover:underline">
          Manage in Portfolio
        </Link>
      </Card>

      <Card title="Agent identity">
        <p className="text-sm" data-testid="settings-ens">
          {ens === undefined ? "Checking the agent's ENS name…" : ens ? `Midbook · ${ens.name}` : "No agent ENS name is configured on this server."}
        </p>
      </Card>

      <Card title="Demo mode">
        <p className="text-sm text-muted-foreground">Invented numbers, labelled “Demo data” everywhere. Nothing is read from Hyperliquid.</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/app?demo=1">Open a demo chat</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/app/portfolio?demo=1">Demo portfolio</Link>
          </Button>
        </div>
      </Card>

      <Card title="What this server has configured">
        <ul className="space-y-2.5 text-sm">
          <Note label="Hyperliquid">Read-only public info API, no keys. Mainnet is never traded.</Note>
          <Note label="Hedera audit log" testid="settings-audit">
            {audit.status === "loading"
              ? "Checking…"
              : audit.status === "error"
                ? "Unavailable right now."
                : audit.configured
                  ? `Live on testnet, topic ${audit.topicId}.`
                  : "Not configured: the console shows demo audit events."}
          </Note>
          <Note label="Explain">Rule-based text unless the operator set an LLM key; every answer says which.</Note>
          <Note label="Execute">
            Hyperliquid testnet only, one approved IOC order per intent, {formatUsd(DEFAULT_POLICY_CONFIG.maxOrderUsd)} per order and{" "}
            {formatUsd(DEFAULT_POLICY_CONFIG.maxDayUsd)} per day. Without the operator's testnet signer it answers “not available”.
          </Note>
          <Note label="Approval">A single-use approval per action: each approval token works once, is kept in memory only and expires.</Note>
        </ul>
      </Card>

      <Card title="Chat history">
        <p className="text-sm text-muted-foreground">
          {sessions.length} saved {sessions.length === 1 ? "chat" : "chats"} in this browser.
        </p>
        {confirm ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Delete every chat in this browser?</span>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                clearStored()
                setConfirm(false)
              }}
              data-testid="settings-clear-confirm"
            >
              Delete all
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" disabled={sessions.length === 0} onClick={() => setConfirm(true)} data-testid="settings-clear">
            Clear chat history
          </Button>
        )}
      </Card>
    </main>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-raised bg-panel/60 p-5">
      <h2 className="font-medium">{title}</h2>
      {children}
    </section>
  )
}

function Note({ label, children, testid }: { label: string; children: ReactNode; testid?: string }) {
  return (
    <li className="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <span className="font-medium">{label}</span>
      <span className="text-muted-foreground" data-testid={testid}>
        {children}
      </span>
    </li>
  )
}
