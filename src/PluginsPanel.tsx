import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import { Link } from "react-router"
import { ArrowLeft, BadgeCheck, CircleCheck, ExternalLink, CircleX, LoaderCircle, Newspaper, Plug, Search, TriangleAlert } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import fillShot from "@/assets/shots/fill.jpg"
import lpShot from "@/assets/shots/lp.jpg"
import positionsShot from "@/assets/shots/positions.jpg"
import receiptShot from "@/assets/shots/receipt.jpg"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { fetchConnectors, hasTest, runConnectorTest, type Connector, type ConnectorStatus, type TestResult } from "@/lib/connectors"
import { addAddress, parseWatchlist, watchlistKey } from "@/lib/watchlist"

// Settings → Plugins, after [02] and [03]: an Active list and a Not active list (filter by kind, search), and a
// connect flow per plugin with the plugin tabs across the top, the account on the left and numbered steps on the right.
type Kind = "connector" | "skill"
const KIND: Record<string, Kind> = {
  hyperliquid: "connector",
  polymarket: "connector",
  uniswap: "connector",
  hedera: "connector",
  ens: "connector",
  news: "connector",
  mcp: "skill",
  x402: "skill",
  telegram: "skill",
  openrouter: "skill",
}
const ORDER = Object.keys(KIND)
// Where each plugin lives: its own app, or how to install it. Only real, public links.
const SITE: Partial<Record<string, { href: string; label: string }>> = {
  hyperliquid: { href: "https://app.hyperliquid.xyz", label: "Open Hyperliquid" },
  polymarket: { href: "https://polymarket.com", label: "Open Polymarket" },
  uniswap: { href: "https://app.uniswap.org", label: "Open Uniswap" },
  hedera: { href: "https://hashscan.io/testnet/topic/0.0.11719294", label: "Open on HashScan" },
  ens: { href: "https://sepolia.app.ens.domains/midbook.eth", label: "Open in ENS" },
  mcp: { href: "https://github.com/0xJian21/midbook#commands", label: "Install" },
  x402: { href: "https://www.x402.org", label: "About x402" },
  openrouter: { href: "https://openrouter.ai", label: "Open OpenRouter" },
}
// The plugin at work inside Midbook: real screens from the app.
const SCREEN: Partial<Record<string, { src: string; alt: string }>> = {
  hyperliquid: { src: positionsShot, alt: "Midbook Portfolio reading Hyperliquid positions" },
  polymarket: { src: fillShot, alt: "A perp hedged with a Polymarket market in Midbook chat" },
  uniswap: { src: lpShot, alt: "A Uniswap v3 position hedged in Midbook" },
  hedera: { src: receiptShot, alt: "A Hedera receipt, verified, in Midbook chat" },
}
// Venues on the way: listed greyed, never clickable.
const SOON = ["Lighter", "Aster", "Paradex", "Bybit"]
const ACTIVE_WORD: Partial<Record<ConnectorStatus, string>> = { live: "Live", read_only: "Read-only", configured: "On", testnet: "Testnet" }
const isActive = (c: Connector) => c.status in ACTIVE_WORD

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ok"; connectors: Connector[] }

function useConnectors() {
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    fetchConnectors().then(
      (d) => live && setLoad({ state: "ok", connectors: d.connectors.filter((c) => c.id in KIND).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)) }),
      (e: unknown) => live && setLoad({ state: "error", message: e instanceof Error ? e.message : "Could not load plugins" }),
    )
    return () => {
      live = false
    }
  }, [attempt])
  return { load, retry: () => (setLoad({ state: "loading" }), setAttempt((a) => a + 1)) }
}

const Mark = ({ id, className = "size-9 rounded-lg" }: { id: string; className?: string }) => (
  <BrandMark id={id} fallback={id === "news" ? Newspaper : Plug} className={className} />
)

const Letter = ({ name }: { name: string }) => (
  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-raised/60 text-sm font-semibold text-subtle">
    {name[0]}
  </span>
)

export function PluginsPanel({ picked, onPick }: { picked: string | null; onPick: (id: string | null) => void }) {
  const { load, retry } = useConnectors()
  if (load.state === "error")
    return (
      <div role="alert" data-testid="plugin-load-error" className="m-5 flex flex-wrap items-center gap-3 rounded-xl border border-status-breached/30 bg-[#34141b] px-4 py-3 text-sm text-status-breached">
        <CircleX className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">Could not load plugins: {load.message}</span>
        <Button variant="outline" size="sm" onClick={retry}>
          Retry
        </Button>
      </div>
    )
  if (load.state === "loading") return <div className="m-5 h-64 animate-pulse rounded-xl bg-raised/40" aria-busy="true" aria-label="Loading plugins" />
  const current = load.connectors.find((c) => c.id === picked)
  return current ? <ConnectFlow connector={current} all={load.connectors} onPick={onPick} /> : <PluginList connectors={load.connectors} onPick={onPick} />
}

function PluginList({ connectors, onPick }: { connectors: Connector[]; onPick: (id: string) => void }) {
  const [kind, setKind] = useState<"all" | Kind>("all")
  const [q, setQ] = useState("")
  const match = (name: string, k: Kind) => (kind === "all" || kind === k) && name.toLowerCase().includes(q.trim().toLowerCase())
  const shown = connectors.filter((c) => match(c.name, KIND[c.id]))
  const soon = SOON.filter((n) => match(n, "connector"))
  return (
    <div className="flex flex-col gap-6 p-5 sm:p-6" data-testid="plugins">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Filter plugins</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter your plugins" className="h-9 pl-9" data-testid="plugin-filter" />
        </label>
        <div role="tablist" aria-label="Plugin kind" className="flex rounded-lg bg-raised/50 p-0.5">
          {(["all", "connector", "skill"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              data-testid={`plugin-kind-${k}`}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow"
            >
              {k === "all" ? "All" : k === "connector" ? "Connectors" : "Skills"}
            </button>
          ))}
        </div>
      </div>
      <Group title="Active" testId="plugins-active">
        {shown.filter(isActive).map((c) => (
          <Row key={c.id} c={c} onPick={onPick} />
        ))}
      </Group>
      <Group title="Not active" testId="plugins-inactive">
        {shown
          .filter((c) => !isActive(c))
          .map((c) => (
            <Row key={c.id} c={c} onPick={onPick} />
          ))}
        {soon.map((n) => (
          <li key={n} className="flex items-center gap-3 rounded-2xl border border-border/60 p-4 opacity-55" data-testid="plugin-soon">
            <Letter name={n} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{n}</p>
              <p className="text-xs text-muted-foreground">Connector · Perps</p>
            </div>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">Coming soon</span>
          </li>
        ))}
      </Group>
    </div>
  )
}

function Group({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="text-base font-semibold">{title}</h3>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2" data-testid={testId}>
        {children}
      </ul>
    </section>
  )
}

// A plugin as a card: its mark, name and state, what it does, and its own app or install link where one exists.
function Row({ c, onPick }: { c: Connector; onPick: (id: string) => void }) {
  const on = isActive(c)
  const site = SITE[c.id]
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-background/40 p-4 transition-colors hover:border-accent/40">
      <button type="button" onClick={() => onPick(c.id)} data-testid={`plugin-item-${c.id}`} className="flex min-w-0 items-start gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Mark id={c.id} className="size-12 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-medium">
            {c.name}
            <BadgeCheck className="size-3.5 text-subtle" aria-label="Verified" />
          </p>
          <p className="text-xs text-muted-foreground">
            {KIND[c.id] === "connector" ? "Connector" : "Skill"} · <span data-testid={`plugin-status-${c.id}`}>{ACTIVE_WORD[c.status] ?? "Off"}</span>
          </p>
          <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{c.summary}</p>
        </div>
      </button>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onPick(c.id)} className="rounded-full bg-raised px-3 py-1.5 text-sm font-medium hover:bg-raised/70">
          {on ? "Details" : "Connect"}
        </button>
        {site && (
          <a href={site.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid={`plugin-site-${c.id}`}>
            {site.label} <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        )}
      </div>
    </li>
  )
}

// What each plugin's connect flow says: an optional note, whether it links a wallet, and the steps with a mini screenshot.
type Step = { text: ReactNode; shot?: ReactNode }
type Flow = { note?: string; wallet?: boolean; steps: Step[] }

const Shot = ({ title, children }: { title?: string; children: ReactNode }) => (
  <div aria-hidden="true" className="mt-3 overflow-hidden rounded-lg border border-white/5 bg-[#070b12] text-[11px] text-[#c9d4e6]">
    {title && <div className="border-b border-white/5 px-3 py-1.5 text-[10px] font-medium tracking-wide text-subtle uppercase">{title}</div>}
    <div className="space-y-1.5 px-3 py-2.5">{children}</div>
  </div>
)
const Hi = ({ children }: { children: ReactNode }) => <span className="text-accent">{children}</span>

const FLOWS: Record<string, Flow> = {
  hyperliquid: {
    note: "Midbook reads your account with no keys. Orders run on Hyperliquid testnet, one approved order at a time.",
    wallet: true,
    steps: [
      { text: <>Open <Hi>Hyperliquid</Hi> and copy your address from the top right.</> },
      { text: <>Paste it on the left and give it a name, like <Hi>Main book</Hi>.</> },
      { text: <>Midbook reads spot, perps and funding. <Hi>Nothing to sign.</Hi></> },
      { text: <>To trade, <Hi>approve each order</Hi> in chat. It is scoped to that one order and expires.</> },
    ],
  },
  polymarket: {
    note: "Midbook reads positions and odds. Polymarket orders are manual for now; in-app orders come next.",
    wallet: true,
    steps: [
      { text: <>Open <Hi>Polymarket</Hi>, go to your profile and copy the wallet address under your name.</> },
      { text: <>Paste it on the left and name it. Your positions show in Portfolio.</> },
      { text: <>Ask the agent to <Hi>hedge a perp</Hi> with a market. It prices both legs.</> },
    ],
  },
  uniswap: {
    steps: [
      { text: <>Nothing to connect: quotes are read from <Hi>Uniswap v3</Hi> on Ethereum.</> },
      { text: <>Ask in chat for a quote.</> },
      { text: <>The quote shows the price, the fee tier and the route before anything moves.</> },
    ],
  },
  hedera: {
    steps: [
      { text: <>Every intent, approval and fill is posted to a <Hi>Hedera testnet</Hi> topic.</> },
      { text: <>Open the <Hi>Receipt on Hedera</Hi> on a filled order and press Verify, or check it on HashScan.</> },
      { text: <>Anyone can read the log; nobody can edit it.</> },
    ],
  },
  ens: {
    steps: [
      { text: <>Wallets show their <Hi>ENS name</Hi> and avatar instead of an address.</> },
      { text: <>Add a wallet by name in Portfolio: type <Hi>vitalik.eth</Hi> instead of the address.</> },
      { text: <>Names resolve read-only on Ethereum.</> },
    ],
  },
  news: {
    steps: [
      { text: <>Midbook reads <Hi>CoinDesk, The Block, Decrypt and Cointelegraph</Hi>.</> },
      { text: <>Open <Hi>Signals</Hi> beside the chat, then drag a story in to ask what it means for your book.</> },
    ],
  },
  mcp: {
    steps: [
      { text: <>Add Midbook to any <Hi>MCP</Hi> client.</>, shot: <Shot title="mcp.json"><pre className="font-figure text-[10px] leading-4">{`{ "mcpServers": { "midbook": {\n  "command": "pnpm", "args": ["mcp"] } } }`}</pre></Shot> },
      { text: <>Two read-only tools: <Hi>group_summary</Hi> and <Hi>explain_group</Hi>.</> },
    ],
  },
  x402: {
    steps: [
      { text: <>Other agents call <Hi>GET /api/x402/summary</Hi>.</> },
      { text: <>It answers <Hi>402 Payment Required</Hi> with the terms; the agent pays and calls again.</> },
    ],
  },
  telegram: {
    steps: [
      { text: <>Message the <Hi>Midbook bot</Hi> on Telegram.</> },
      { text: <>It sends an alert when a hedge drifts past your threshold.</> },
    ],
  },
  openrouter: {
    steps: [
      { text: <>The agent answers with a small model through <Hi>OpenRouter</Hi>.</> },
      { text: <>Each chat has a token budget; the agent says when it runs out.</> },
    ],
  },
}

function useLiveCheck(id: string) {
  const [r, setR] = useState<TestResult | null>(null)
  useEffect(() => {
    if (!hasTest(id)) return
    const ctrl = new AbortController()
    runConnectorTest(id, fetch, ctrl.signal).then(
      (x) => !ctrl.signal.aborted && setR(x),
      () => !ctrl.signal.aborted && setR({ ok: false, text: "Could not reach it just now" }),
    )
    return () => ctrl.abort()
  }, [id])
  return hasTest(id) ? (r ?? "loading") : null
}

function ConnectFlow({ connector: c, all, onPick }: { connector: Connector; all: Connector[]; onPick: (id: string | null) => void }) {
  const flow = FLOWS[c.id]
  const kind = KIND[c.id]
  const live = useLiveCheck(c.id)
  return (
    <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-6" data-testid={`plugin-card-${c.id}`}>
      <button type="button" onClick={() => onPick(null)} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="plugin-back">
        <ArrowLeft className="size-4" aria-hidden="true" /> All plugins
      </button>
      <div role="tablist" aria-label={kind === "connector" ? "Connectors" : "Skills"} className="flex flex-wrap gap-2">
        {all
          .filter((x) => KIND[x.id] === kind)
          .map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === c.id}
              onClick={() => onPick(x.id)}
              data-testid={`plugin-tab-${x.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background/40 py-1 pr-3 pl-1 text-sm outline-none hover:bg-raised/60 focus-visible:ring-2 focus-visible:ring-ring aria-selected:border-accent/50 aria-selected:bg-raised"
            >
              <Mark id={x.id} className="size-6 rounded-full" />
              {x.name}
            </button>
          ))}
        {kind === "connector" &&
          SOON.map((n) => (
            <span key={n} className="inline-flex items-center gap-2 rounded-full border border-border/60 py-1 pr-3 pl-1 text-sm text-subtle opacity-60" title="Coming soon">
              <span className="grid size-6 place-items-center rounded-full bg-raised text-[11px] font-semibold">{n[0]}</span>
              {n}
            </span>
          ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-label="Link account" className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <Mark id={c.id} className="size-14 rounded-2xl" />
            <div className="min-w-0">
              <h3 className="text-lg font-semibold">{c.name}</h3>
              <p className="text-xs text-muted-foreground" data-testid="plugin-state">
                {isActive(c) ? `Active · ${ACTIVE_WORD[c.status]}` : "Not active yet"}
              </p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">{c.summary}</p>
          {SITE[c.id] && (
            <a href={SITE[c.id]!.href} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-90" data-testid="plugin-site">
              {SITE[c.id]!.label} <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          )}
          {live && (
            <p role="status" data-testid={`plugin-live-${c.id}`} className="flex items-start gap-1.5 text-sm">
              {live === "loading" ? (
                <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-subtle" aria-hidden="true" />
              ) : live.ok ? (
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-status-healthy" aria-hidden="true" />
              ) : (
                <CircleX className="mt-0.5 size-4 shrink-0 text-status-breached" aria-hidden="true" />
              )}
              <span className="min-w-0 break-words">{live === "loading" ? "Checking it live…" : `${live.ok ? "Live now" : "Not reachable"}: ${live.text}`}</span>
            </p>
          )}
          {flow?.note && (
            <p className="flex gap-2 rounded-xl border border-status-drifting/40 bg-[#2e2410]/50 px-4 py-3 text-sm text-status-drifting">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {flow.note}
            </p>
          )}
          {flow?.wallet && <LinkWallet venue={c.name} />}
        </section>
        <div className="min-w-0 space-y-4">
        {SCREEN[c.id] && (
          <figure className="space-y-1.5" data-testid="plugin-screen">
            <img src={SCREEN[c.id]!.src} alt={SCREEN[c.id]!.alt} loading="lazy" className="aspect-[1.6] w-full rounded-xl border border-border object-cover object-top" />
            <figcaption className="text-xs text-muted-foreground">In Midbook</figcaption>
          </figure>
        )}
        <ol className="min-w-0 space-y-4" aria-label="Steps" data-testid="plugin-steps">
          {flow?.steps.map((s, i) => (
            <li key={i} className="relative rounded-xl border border-border bg-background/40 p-4 pt-5 text-sm">
              <span className="absolute -top-2.5 right-4 rounded-full border border-accent/40 bg-card px-2.5 py-0.5 text-[11px] font-medium text-accent">Step {i + 1}</span>
              {s.text}
              {s.shot}
            </li>
          ))}
        </ol>
        </div>
      </div>
    </div>
  )
}

// Adds a watch-only wallet to the Portfolio book, by nickname. Read-only: nothing is signed.
function LinkWallet({ venue }: { venue: string }) {
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  function submit(e: FormEvent) {
    e.preventDefault()
    const key = watchlistKey()
    const list = parseWatchlist(localStorage.getItem(key))
    const r = addAddress(list, address)
    if (!r.ok) return setMsg({ ok: false, text: r.error })
    const label = name.trim() || `Wallet ${r.list.length}`
    const next = r.list.map((w) => (w.address.toLowerCase() === address.trim().toLowerCase() ? { ...w, label } : w))
    localStorage.setItem(key, JSON.stringify(next))
    setMsg({ ok: true, text: `${label} is in your book, watch-only.` })
    setAddress("")
    setName("")
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-xl border border-border bg-background/40 p-4" data-testid="plugin-link">
      <h4 className="text-sm font-semibold">Link account</h4>
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Account name" aria-label="Account name" maxLength={40} />
      <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={`Your ${venue} address`} aria-label={`${venue} address`} spellCheck={false} autoComplete="off" />
      <Button type="submit" className="w-full" disabled={!address.trim()} data-testid="plugin-link-add">
        Add to my book
      </Button>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-status-healthy" : "text-status-breached"}`} data-testid="plugin-link-msg">
          {msg.text}{" "}
          {msg.ok && (
            <Link to="/app/portfolio" className="text-accent underline-offset-4 hover:underline">
              Open Portfolio
            </Link>
          )}
        </p>
      )}
    </form>
  )
}
