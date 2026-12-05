import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { BrandMark } from "@/BrandMark"
import { ConsoleModal, ListItem } from "@/ConsoleModal"
import { GENERIC_SETUP, SETUP } from "@/lib/connectorSetup"
import {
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
  RefreshCw,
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

// Brand marks (BrandMark) for venues and services; a lucide icon for the rest.
const ICON: Record<string, LucideIcon> = { news: Newspaper, "more-dexs": Plug }

function Mark({ id, className }: { id: string; className?: string }) {
  return <BrandMark id={id} fallback={ICON[id] ?? Plug} className={className} />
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

function Detail({ connector }: { connector: Connector }) {
  const setup = SETUP[connector.id] ?? GENERIC_SETUP
  return (
    <article data-testid={`plugin-card-${connector.id}`} aria-labelledby={`plugin-name-${connector.id}`} className="flex min-w-0 flex-col gap-5 p-5 sm:p-6">
      <header className="flex items-start gap-3.5">
        <Mark id={connector.id} className="size-12" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 id={`plugin-name-${connector.id}`} className="text-lg font-semibold">
              {connector.name}
            </h3>
            <StatusBadge status={connector.status} />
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
      <section aria-labelledby={`setup-${connector.id}`} className="space-y-3 rounded-xl border border-border bg-background/40 p-4">
        <h4 id={`setup-${connector.id}`} className="text-sm font-semibold">
          How to connect
        </h4>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          {setup.steps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <pre className="overflow-x-auto rounded-lg border border-border bg-[#0a1019] p-3 font-figure text-xs leading-relaxed text-[#c9d4e6]" data-testid={`plugin-config-${connector.id}`}>
          {setup.config}
        </pre>
      </section>
      <div className="border-t border-border pt-4">
        <TestRow connector={connector} />
      </div>
    </article>
  )
}

// Always offered under Add connector: any DEX with an MCP server plugs in the same way.
const MORE_DEXS = { id: "more-dexs", name: "More DEXs via MCP", summary: "Any venue that exposes read tools over MCP plugs in the same way." }

function AddConnector({ upcoming }: { upcoming: Connector[] }) {
  const items = [...upcoming.map((c) => ({ id: c.id, name: c.name, summary: c.summary, note: c.note })), { ...MORE_DEXS, note: "" }]
  return (
    <div className="flex flex-col gap-5 p-5 sm:p-6" data-testid="plugin-add-dialog">
      <div>
        <h3 className="text-lg font-semibold">Add a connector</h3>
        <p className="mt-1 text-sm text-muted-foreground">Each venue is a connector. Hyperliquid was the first; these are next.</p>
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
      <section className="space-y-3 rounded-xl border border-border bg-background/40 p-4">
        <h4 className="text-sm font-semibold">How to connect your own</h4>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          {GENERIC_SETUP.steps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <pre className="overflow-x-auto rounded-lg border border-border bg-[#0a1019] p-3 font-figure text-xs text-[#c9d4e6]">{GENERIC_SETUP.config}</pre>
      </section>
      <div className="flex gap-3 rounded-xl border border-accent/25 bg-accent/5 p-4 text-sm">
        <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">Connecting is read-only first.</span> Midbook reads balances and markets and holds nothing.
          When an action is needed, the agent drafts an intent and you give it a single-use approval: scoped to that action, and expiring.
        </p>
      </div>
    </div>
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

const ADD = "add"

// /app/plugins: the connectors in a Claude-settings-style modal over the chat. ?c=<id> picks one.
export function PluginsPage() {
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const [params, setParams] = useSearchParams()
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
  const picked = params.get("c")
  const selected = picked === ADD ? ADD : (active.find((c) => c.id === picked) ?? active[0])
  const pick = (id: string) => setParams((p) => (p.set("c", id), p), { replace: true })

  const list = (
    <div className="flex flex-col gap-3">
      {load.state === "ok" && (
        <div className="px-2 pt-1">
          <Summary connectors={connectors} />
        </div>
      )}
      {load.state === "loading" && <div className="h-64 animate-pulse rounded-xl bg-raised/40" aria-busy="true" aria-label="Loading connectors" />}
      <ul className="flex flex-col gap-0.5" data-testid="plugin-grid">
        {active.map((c) => (
          <li key={c.id}>
            <ListItem
              selected={selected !== ADD && selected?.id === c.id}
              onSelect={() => pick(c.id)}
              icon={<Mark id={c.id} className="size-7 rounded-lg" />}
              label={c.name}
              trailing={<StatusDot status={c.status} testId={`plugin-status-${c.id}`} />}
              testId={`plugin-item-${c.id}`}
            />
          </li>
        ))}
      </ul>
      {load.state === "ok" && (
        <button
          type="button"
          onClick={() => pick(ADD)}
          data-testid="plugin-add"
          className={`flex items-center gap-2.5 rounded-lg border border-dashed px-2 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
            selected === ADD ? "border-accent/60 bg-raised text-foreground" : "border-[#24344f] text-muted-foreground hover:text-foreground"
          }`}
        >
          <span className="grid size-7 place-items-center rounded-lg border border-border bg-card text-accent">
            <Plus className="size-4" aria-hidden="true" />
          </span>
          Add connector
        </button>
      )}
    </div>
  )

  const detail =
    load.state === "error" ? (
      <div role="alert" data-testid="plugin-load-error" className="m-5 flex flex-wrap items-center gap-3 rounded-xl border border-status-breached/30 bg-[#34141b] px-4 py-3 text-sm text-status-breached">
        <CircleX className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">Could not load connectors: {load.message}</span>
        <Button variant="outline" size="sm" onClick={reload}>
          Retry
        </Button>
      </div>
    ) : load.state === "loading" ? null : (
      <>
        {load.data.offline && (
          <p data-testid="plugin-offline" className="mx-5 mt-5 flex items-center gap-2 rounded-xl border border-status-drifting/30 bg-[#2e2410] px-4 py-3 text-sm text-status-drifting">
            <CircleDashed className="size-4 shrink-0" aria-hidden="true" />
            Offline test mode: this server's network reads (quotes, ENS, audit) are switched off, so their tests fail.
          </p>
        )}
        {selected === ADD ? <AddConnector upcoming={upcoming} /> : selected && <Detail key={selected.id} connector={selected} />}
      </>
    )

  return (
    <ConsoleModal
      title="Plugins"
      description="Every venue is a connector. Each one shows what this server can really do right now; press Test to make a live call."
      list={list}
      detail={detail}
      showDetail={picked !== null || load.state === "error"}
      onBack={() => setParams((p) => (p.delete("c"), p), { replace: true })}
      testId="plugins-modal"
    />
  )
}

function StatusDot({ status, testId }: { status: ConnectorStatus; testId: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span data-testid={testId} className={`inline-flex shrink-0 items-center gap-1 text-[11px] ${s.text}`} title={STATUS_WORD[status]}>
      <s.icon className="size-3" aria-hidden="true" />
      <span>{STATUS_WORD[status]}</span>
    </span>
  )
}
