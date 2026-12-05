import { useCallback, useEffect, useState } from "react"
import { Dialog } from "radix-ui"
import {
  Bot,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleX,
  Clock,
  Eye,
  FlaskConical,
  KeyRound,
  LoaderCircle,
  Newspaper,
  Plug,
  Plus,
  Radio,
  ReceiptText,
  RefreshCw,
  Send,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  fetchConnectors,
  hasTest,
  runConnectorTest,
  STATUS_WORD,
  type Capability,
  type Connector,
  type ConnectorStatus,
  type ConnectorsResponse,
  type TestResult,
} from "@/lib/connectors"

// Status colours: teal for working, amber for testnet (real but not mainnet), grey for off. Always icon + word.
const ON = "bg-[#0e2a24] border-status-healthy/30"
const TEST = "bg-[#2e2410] border-status-drifting/30"
const OFF = "bg-muted/60 border-border"
const STATUS_STYLE: Record<ConnectorStatus, { icon: LucideIcon; fill: string; text: string }> = {
  live: { icon: Radio, fill: ON, text: "text-status-healthy" },
  read_only: { icon: Eye, fill: ON, text: "text-status-healthy" },
  configured: { icon: CircleCheck, fill: ON, text: "text-status-healthy" },
  testnet: { icon: FlaskConical, fill: TEST, text: "text-status-drifting" },
  not_configured: { icon: CircleMinus, fill: OFF, text: "text-muted-foreground" },
  coming_soon: { icon: Clock, fill: OFF, text: "text-muted-foreground" },
}

// Monogram chips for venues, lucide icons for services. No third-party logo files.
const MARK: Record<string, { mono?: string; icon?: LucideIcon }> = {
  hyperliquid: { mono: "HL" },
  uniswap: { mono: "UNI" },
  ens: { mono: "ENS" },
  hedera: { mono: "HBAR" },
  polymarket: { mono: "POLY" },
  mcp: { icon: Plug },
  x402: { icon: ReceiptText },
  telegram: { icon: Send },
  openrouter: { icon: Sparkles },
  news: { icon: Newspaper },
}

function Mark({ id }: { id: string }) {
  const m = MARK[id] ?? { icon: Plug }
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-gradient-to-br from-[#1c2b44] to-[#131f33] text-[#c9d4e6] shadow-inner"
    >
      {m.mono ? <span className="font-figure text-[0.7rem] font-semibold tracking-tight">{m.mono}</span> : m.icon && <m.icon className="size-4.5" />}
    </span>
  )
}

export function StatusBadge({ status, testId }: { status: ConnectorStatus; testId?: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span data-testid={testId} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.fill} ${s.text}`}>
      <s.icon className="size-3.5" aria-hidden="true" />
      {STATUS_WORD[status]}
    </span>
  )
}

function CapabilityChip({ cap }: { cap: Capability }) {
  const s = STATUS_STYLE[cap.status]
  const off = cap.status === "not_configured" || cap.status === "coming_soon"
  return (
    <li
      className={`inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-0.5 text-xs ${off ? "text-muted-foreground" : "text-foreground"}`}
      title={`${cap.label}: ${STATUS_WORD[cap.status]}`}
    >
      <s.icon className={`size-3 ${s.text}`} aria-hidden="true" />
      {cap.label}
      <span className="sr-only">: {STATUS_WORD[cap.status]}</span>
      {cap.status === "not_configured" && <span className="text-muted-foreground/80">· off</span>}
    </li>
  )
}

type TestState = { running: true } | { running: false; result: TestResult | null }

function TestRow({ connector }: { connector: Connector }) {
  const [state, setState] = useState<TestState>({ running: false, result: null })
  if (connector.status === "coming_soon") {
    return <p className="text-xs text-muted-foreground">Ships in a later release.</p>
  }
  if (!hasTest(connector.id)) {
    return <p className="text-xs text-muted-foreground">Config status only: no live call from this page.</p>
  }
  const run = async () => {
    setState({ running: true })
    setState({ running: false, result: await runConnectorTest(connector.id) })
  }
  const result = state.running ? null : state.result
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={run}
        disabled={state.running}
        data-testid={`plugin-test-${connector.id}`}
        aria-label={`Test ${connector.name}`}
      >
        {state.running ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
        {state.running ? "Testing" : "Test"}
      </Button>
      <p role="status" data-testid={`plugin-result-${connector.id}`} className="flex min-w-0 items-start gap-1.5 text-xs">
        {result &&
          (result.ok ? (
            <CircleCheck className="mt-px size-3.5 shrink-0 text-status-healthy" aria-hidden="true" />
          ) : (
            <CircleX className="mt-px size-3.5 shrink-0 text-status-breached" aria-hidden="true" />
          ))}
        {result && (
          <span className={`min-w-0 break-words ${result.ok ? "font-figure text-foreground" : "text-status-breached"}`}>
            <span className="sr-only">{result.ok ? "Passed: " : "Failed: "}</span>
            {result.text}
          </span>
        )}
      </p>
    </div>
  )
}

function ConnectorCard({ connector }: { connector: Connector }) {
  const soon = connector.status === "coming_soon"
  return (
    <article
      data-testid={`plugin-card-${connector.id}`}
      aria-labelledby={`plugin-name-${connector.id}`}
      className={`flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-[#24344f] ${soon ? "opacity-80" : ""}`}
    >
      <header className="flex items-start gap-3">
        <Mark id={connector.id} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <h3 id={`plugin-name-${connector.id}`} className="text-[0.95rem] font-semibold text-foreground">
              {connector.name}
            </h3>
            <StatusBadge status={connector.status} testId={`plugin-status-${connector.id}`} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{connector.summary}</p>
        </div>
      </header>
      <ul className="flex flex-wrap gap-1.5" aria-label="Capabilities">
        {connector.capabilities.map((c) => (
          <CapabilityChip key={c.label} cap={c} />
        ))}
      </ul>
      <p className="text-xs leading-relaxed text-[#74829a]">{connector.note}</p>
      <div className="mt-auto border-t border-border pt-3">
        <TestRow connector={connector} />
      </div>
    </article>
  )
}

// Always listed in the Add dialog: any DEX with an MCP server plugs in the same way.
const MORE_DEXS = {
  id: "more-dexs",
  name: "More DEXs via MCP",
  summary: "Any venue that exposes read tools over MCP plugs in the same way.",
}

function AddConnectorDialog({ upcoming }: { upcoming: Connector[] }) {
  const items = [...upcoming.map((c) => ({ id: c.id, name: c.name, summary: c.summary, note: c.note })), { ...MORE_DEXS, note: "" }]
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button
          type="button"
          data-testid="plugin-add"
          className="group flex min-h-48 min-w-0 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#24344f] bg-transparent p-5 text-center text-muted-foreground transition-colors outline-none hover:border-accent/60 hover:bg-card/40 hover:text-foreground focus-visible:ring-3 focus-visible:ring-accent/50"
        >
          <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-accent transition-transform group-hover:scale-105">
            <Plus className="size-5" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-foreground">Add connector</span>
          <span className="max-w-60 text-xs">Polymarket, news sources and more DEXs. Read-only first.</span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          data-testid="plugin-add-dialog"
          className="dark fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-2xl border border-border bg-card p-6 text-foreground shadow-2xl shadow-black/50 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold">Add a connector</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Each venue is a connector. Hyperliquid was the first; these are next.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <ul className="flex flex-col gap-2">
            {items.map((c) => (
              <li key={c.id} data-testid={`plugin-add-${c.id}`} className="flex items-start gap-3 rounded-xl border border-border bg-background/40 p-3">
                <Mark id={c.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{c.name}</span>
                    <StatusBadge status="coming_soon" />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{c.summary}</p>
                  {c.note && <p className="mt-1 text-xs text-[#74829a]">{c.note}</p>}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex gap-3 rounded-xl border border-accent/25 bg-accent/5 p-4 text-sm">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Connecting is read-only first.</span> Midbook reads balances and markets and holds
              nothing. When an action is needed, the agent drafts an intent and you approve it with a one-time key: single use, scoped to
              that action, and expiring.
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ok"; data: ConnectorsResponse }

function Summary({ connectors }: { connectors: Connector[] }) {
  const counts = new Map<ConnectorStatus, number>()
  for (const c of connectors) counts.set(c.status, (counts.get(c.status) ?? 0) + 1)
  const order: ConnectorStatus[] = ["live", "read_only", "configured", "testnet", "not_configured", "coming_soon"]
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Connector status summary" data-testid="plugin-summary">
      {order
        .filter((s) => counts.get(s))
        .map((s) => (
          <li key={s} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <StatusBadge status={s} />
            <span className="font-figure">{counts.get(s)}</span>
          </li>
        ))}
    </ul>
  )
}

// The Plugins page content only (no app shell): the chat console renders it at /app/plugins inside its sidebar layout.
export function PluginsPage() {
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const reload = useCallback(() => {
    setLoad({ state: "loading" })
    fetchConnectors()
      .then((data) => setLoad({ state: "ok", data }))
      .catch((e: unknown) => setLoad({ state: "error", message: e instanceof Error ? e.message : "Could not load connectors" }))
  }, [])
  useEffect(() => {
    let live = true
    fetchConnectors()
      .then((data) => live && setLoad({ state: "ok", data }))
      .catch((e: unknown) => live && setLoad({ state: "error", message: e instanceof Error ? e.message : "Could not load connectors" }))
    return () => {
      live = false
    }
  }, [])

  const connectors = load.state === "ok" ? load.data.connectors : []
  const active = connectors.filter((c) => c.status !== "coming_soon")
  const upcoming = connectors.filter((c) => c.status === "coming_soon")

  return (
    <section className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10" aria-labelledby="plugins-title">
      <header className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-accent uppercase">
          <Bot className="size-3.5" aria-hidden="true" /> Plugins
        </p>
        <h1 id="plugins-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Connectors
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Midbook is an agent for your whole on-chain portfolio. Every venue is a connector, and Hyperliquid is the first one. Each card shows
          what this server can really do right now. Press Test to make a live call.
        </p>
        {load.state === "ok" && <Summary connectors={connectors} />}
      </header>

      {load.state === "ok" && load.data.offline && (
        <p data-testid="plugin-offline" className="flex items-center gap-2 rounded-xl border border-status-drifting/30 bg-[#2e2410] px-4 py-3 text-sm text-status-drifting">
          <CircleDashed className="size-4 shrink-0" aria-hidden="true" />
          Offline test mode: this server's network reads (quotes, ENS, audit) are switched off, so their tests fail.
        </p>
      )}

      {load.state === "loading" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading connectors">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-56 animate-pulse rounded-2xl border border-border bg-card/60" />
          ))}
        </div>
      )}

      {load.state === "error" && (
        <div role="alert" data-testid="plugin-load-error" className="flex flex-wrap items-center gap-3 rounded-xl border border-status-breached/30 bg-[#34141b] px-4 py-3 text-sm text-status-breached">
          <CircleX className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">Could not load connectors: {load.message}</span>
          <Button variant="outline" size="sm" onClick={reload}>
            Retry
          </Button>
        </div>
      )}

      {load.state === "ok" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="plugin-grid">
            {active.map((c) => (
              <ConnectorCard key={c.id} connector={c} />
            ))}
            <AddConnectorDialog upcoming={upcoming} />
          </div>
          {upcoming.length > 0 && (
            <section aria-labelledby="plugins-next" className="flex flex-col gap-4">
              <h2 id="plugins-next" className="text-sm font-semibold text-muted-foreground">
                Coming next
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {upcoming.map((c) => (
                  <ConnectorCard key={c.id} connector={c} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  )
}
