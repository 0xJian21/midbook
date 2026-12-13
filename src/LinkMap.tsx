import { useEffect, useMemo, useState, type DragEvent } from "react"
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { Link2, Newspaper, Trash2, Wand2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatUsd, groupLegs } from "@/lib/hedge"
import type { Portfolio } from "@/lib/hyperliquid"
import { loadPermissions } from "@/lib/permissions"
import { autoPairs, cleanLinks, linkStats, parseLinks, PLATFORM_LABEL, type Item, type Link } from "@/lib/portfolioModel"
import { parseSignal, SIGNAL_MIME, type MarketSignal } from "@/lib/signals/drop"
import type { AttachedSource } from "@/lib/signals/types"
import { readWalletSession } from "@/lib/walletSession"

// Links are kept per wallet (or demo), like chats.
const linksKey = (demo: boolean) => `midbook.links.v1:${demo ? "demo" : (readWalletSession()?.address.toLowerCase() ?? "guest")}`

// open: left unhedged by the last Auto-link.
type Bubble = { item: Item; r: number; linked: boolean; open?: boolean }
type MarketData = { market: MarketSignal }
type BoxData = { title: string; sub: string; kind: "wallet" | "venue" }

const COL = { wallet: 0, venue: 220, position: 450, market: 1000 }

function BubbleNode({ data }: NodeProps<Node<Bubble>>) {
  const { item, r, linked, open } = data
  const tone = item.side === "short" ? "from-[#3a2a10] to-[#2a1e0c] border-status-drifting/50" : "from-[#0f2f28] to-[#0b221d] border-status-healthy/50"
  return (
    <div
      className={`grid place-items-center rounded-full border bg-gradient-to-br text-center shadow-lg ${tone} ${linked ? "ring-2 ring-accent/70" : ""} ${open ? "outline-2 outline-offset-4 outline-dashed outline-status-breached" : ""}`}
      data-open={open ? "true" : undefined}
      style={{ width: r * 2, height: r * 2 }}
      data-testid={`map-node-${item.id}`}
      title={`${item.coin} ${item.platform === "spot" ? "spot" : `perp ${item.side}`} · ${item.valueUsd === null ? "no price" : formatUsd(item.valueUsd)}`}
    >
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="leading-tight">
        <div className="text-xs font-semibold">{item.coin}</div>
        <div className="text-[10px] text-muted-foreground">{item.platform === "spot" ? "spot" : item.side}</div>
        {r > 34 && <div className="font-figure text-[10px]">{item.valueUsd === null ? "—" : formatUsd(item.valueUsd).replace(/\.\d\d$/, "")}</div>}
      </div>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  )
}

function BoxNode({ data }: NodeProps<Node<BoxData>>) {
  return (
    <div className={`min-w-36 rounded-xl border px-3 py-2 text-xs shadow ${data.kind === "wallet" ? "border-accent/40 bg-card" : "border-border bg-background"}`}>
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="font-semibold">{data.title}</div>
      <div className="text-muted-foreground">{data.sub}</div>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  )
}

function MarketNode({ data }: NodeProps<Node<MarketData>>) {
  return (
    <div className="w-48 rounded-xl border border-[#2E5CFF]/60 bg-[#0d1733] px-3 py-2 text-xs shadow" data-testid="map-market">
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="text-[10px] text-[#8fa6ff]">Polymarket · preview</div>
      <div className="font-medium">{data.market.question}</div>
      <div className="font-figure text-muted-foreground">
        {data.market.outcome} {Math.round(data.market.price * 100)}%
      </div>
    </div>
  )
}

const nodeTypes = { bubble: BubbleNode, box: BoxNode, market: MarketNode }

function layout(items: Item[], list: { address: string; portfolio: Portfolio }[], markets: MarketSignal[], links: Link[], demo: boolean, names: Record<string, string>): { nodes: Node[]; edges: Edge[] } {
  const max = Math.max(1, ...items.map((i) => i.valueUsd ?? 0))
  const linked = new Set(links.flatMap((l) => ["perpId" in l ? [l.spotId, l.perpId] : [l.spotId]].flat()))
  const nodes: Node[] = []
  const edges: Edge[] = []
  // Wallets, then venues, then spot bubbles and perp bubbles in their own columns, so a link reads left to right.
  const colX = { spot: COL.position, perps: COL.position + 290 } as Record<string, number>
  const colY: Record<string, number> = { spot: 0, perps: 0 }
  let wy = 0
  list.forEach((w, wi) => {
    const mine = items.filter((i) => i.address === w.address)
    const wid = `w:${w.address}`
    const start = Math.max(colY.spot, colY.perps, wy)
    colY.spot = colY.perps = start
    const venueYs: number[] = []
    for (const p of ["spot", "perps"] as const) {
      const xs = mine.filter((i) => i.platform === p)
      if (xs.length === 0) continue
      const vid = `v:${w.address}:${p}`
      const top = colY[p]
      for (const i of xs) {
        const r = 24 + 34 * Math.sqrt((i.valueUsd ?? 0) / max)
        nodes.push({ id: i.id, type: "bubble", position: { x: colX[p] + (40 - r), y: colY[p] }, data: { item: i, r, linked: linked.has(i.id) } })
        edges.push({ id: `${vid}->${i.id}`, source: vid, target: i.id, style: { stroke: "#2a3a55" } })
        colY[p] += r * 2 + 14
      }
      const vy = (top + colY[p]) / 2 - 24 + (p === "perps" ? 30 : -30)
      venueYs.push(vy)
      nodes.push({ id: vid, type: "box", position: { x: COL.venue, y: vy }, data: { title: `Hyperliquid ${p === "spot" ? "spot" : "perps"}`, sub: PLATFORM_LABEL[p], kind: "venue" }, draggable: false })
      edges.push({ id: `${wid}->${vid}`, source: wid, target: vid, style: { stroke: "#2a3a55" } })
    }
    const mid = venueYs.length ? venueYs.reduce((a, b) => a + b, 0) / venueYs.length : start
    nodes.push({
      id: wid,
      type: "box",
      position: { x: COL.wallet, y: mid },
      data: { title: demo ? "Sample wallet" : (names[w.address.toLowerCase()] ?? `Wallet ${wi + 1}`), sub: "Wallet", kind: "wallet" },
      draggable: false,
    })
    wy = Math.max(colY.spot, colY.perps) + 40
  })
  markets.forEach((m, k) => nodes.push({ id: `m:${m.question}`, type: "market", position: { x: COL.market, y: 20 + k * 110 }, data: { market: m } }))
  // Auto-detected hedge pairs, dashed.
  for (const l of list) {
    for (const g of groupLegs(l.portfolio.positions, l.portfolio.balances, l.portfolio.markets).filter((g) => g.hedged)) {
      const spot = items.find((i) => i.address === l.address && i.platform === "spot" && i.coin === g.underlying)
      const perp = items.find((i) => i.address === l.address && i.platform === "perps" && i.coin === g.underlying)
      if (spot && perp && !links.some((x) => x.spotId === spot.id))
        edges.push({ id: `auto:${spot.id}`, source: spot.id, target: perp.id, type: "smoothstep", style: { stroke: "#4b5b78", strokeDasharray: "4 4" }, label: "auto pair", labelStyle: { fill: "#8b99ae", fontSize: 10 }, labelBgStyle: { fill: "#0b0f14" } })
    }
  }
  return { nodes, edges }
}

type MapProps = { items: Item[]; list: { address: string; portfolio: Portfolio }[]; demo: boolean; names: Record<string, string> }

function MapView({ items, list, demo, names }: MapProps) {
  const key = linksKey(demo)
  const [links, setLinks] = useState<Link[]>(() => cleanLinks(parseLinks(localStorage.getItem(key)), items))
  const [markets, setMarkets] = useState<MarketSignal[]>(() => links.flatMap((l) => ("market" in l ? [l.market] : [])))
  const [context, setContext] = useState<AttachedSource[]>([])
  const [note, setNote] = useState("")
  const [unhedged, setUnhedged] = useState<Set<string>>(new Set())
  const threshold = loadPermissions().driftPct
  const base = useMemo(() => layout(items, list, markets, links, demo, names), [items, list, markets, links, demo, names])
  const [nodes, setNodes, onNodesChange] = useNodesState(base.nodes)
  useEffect(() => setNodes(base.nodes), [base, setNodes])
  const flow = useReactFlow()

  const save = (next: Link[]) => {
    setLinks(next)
    localStorage.setItem(key, JSON.stringify(next))
  }
  const byId = (id: string) => items.find((i) => i.id === id)

  // Auto-link: pair every spot holding with a short perp on the same coin, then say what is left unhedged.
  function autoLink() {
    const { pairs, unpaired } = autoPairs(items)
    const fresh = pairs.filter((p) => !links.some((l) => l.spotId === p.spotId))
    save([...links.filter((l) => !fresh.some((p) => p.spotId === l.spotId)), ...fresh])
    const open = [...new Set(unpaired.map((i) => `${i.coin} ${i.platform === "spot" ? "spot" : `perp ${i.side}`}`))]
    setUnhedged(new Set(unpaired.map((i) => i.id)))
    setNote(`${pairs.length === 0 ? "No offsetting pairs found." : `Linked ${pairs.length} hedge ${pairs.length === 1 ? "pair" : "pairs"}.`}${open.length ? ` Unhedged: ${open.join(", ")}.` : " Everything is paired."}`)
  }

  function link(spotId: string, target: string) {
    const spot = byId(spotId)
    if (!spot || spot.platform !== "spot") return setNote("Drag a spot position onto a perp or a Polymarket market.")
    const perp = byId(target)
    const market = markets.find((m) => `m:${m.question}` === target)
    if (perp?.platform === "perps") {
      save([...links.filter((l) => l.spotId !== spotId), { spotId, perpId: perp.id }])
      setNote(`Linked ${spot.coin} spot to the ${perp.coin} perp.`)
    } else if (market) {
      save([...links.filter((l) => l.spotId !== spotId), { spotId, market }])
      setNote(`Linked ${spot.coin} spot to “${market.question}”.`)
    }
  }

  const edges: Edge[] = [
    ...base.edges,
    ...links.map((l): Edge => {
      const spot = byId(l.spotId)!
      if ("perpId" in l) {
        const s = linkStats(spot, byId(l.perpId)!, threshold)
        return {
          id: `link:${l.spotId}`,
          source: l.spotId,
          target: l.perpId,
          type: "smoothstep",
          animated: true,
          style: { stroke: s.drifted ? "#f5a524" : "#6E8BFF", strokeWidth: 2 },
          label: `net ${formatUsd(s.netUsd)}${s.driftPct === null ? "" : ` · drift ${s.driftPct > 0 ? "+" : ""}${s.driftPct.toFixed(1)}%`}`,
          labelStyle: { fill: "#e8eef6", fontSize: 11 },
          labelBgStyle: { fill: "#111b2b" },
        }
      }
      return { id: `link:${l.spotId}`, source: l.spotId, target: `m:${l.market.question}`, animated: true, style: { stroke: "#2E5CFF", strokeWidth: 2 }, label: "hedge pair", labelStyle: { fill: "#8fa6ff", fontSize: 11 }, labelBgStyle: { fill: "#111b2b" } }
    }),
  ]

  function onDrop(e: DragEvent) {
    const signal = parseSignal(e.dataTransfer.getData(SIGNAL_MIME))
    if (!signal) return
    e.preventDefault()
    if (signal.kind === "market") {
      if (!markets.some((m) => m.question === signal.market.question)) setMarkets((m) => [...m, signal.market])
      setNote("Market added: drag a spot position onto it to link a hedge.")
    } else {
      setContext((c) => (c.some((x) => x.url === signal.source.url) ? c : [...c, signal.source]))
      setNote("News attached to the map as context.")
    }
  }

  const spots = items.filter((i) => i.platform === "spot")
  const targets = [...items.filter((i) => i.platform === "perps").map((i) => ({ id: i.id, label: `${i.coin} perp ${i.side}` })), ...markets.map((m) => ({ id: `m:${m.question}`, label: `Polymarket: ${m.question}` }))]
  const [pick, setPick] = useState({ spot: "", target: "" })

  return (
    <div className="space-y-3" data-testid="link-map">
      <div
        className="h-[520px] overflow-hidden rounded-xl border border-border bg-[#080c11]"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(SIGNAL_MIME)) {
            e.preventDefault()
            e.dataTransfer.dropEffect = "copy"
          }
        }}
        onDrop={onDrop}
        data-testid="map-canvas"
      >
        <ReactFlow
          nodes={unhedged.size ? nodes.map((n) => (n.type === "bubble" && unhedged.has(n.id) ? { ...n, data: { ...n.data, open: true } } : n)) : nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onNodeDragStop={(_, node) => {
            // The perp or market under the dropped bubble's centre (nearest centre when several overlap).
            const c = { x: node.position.x + (node.measured?.width ?? 0) / 2, y: node.position.y + (node.measured?.height ?? 0) / 2 }
            const centre = (n: Node) => ({ x: n.position.x + (n.measured?.width ?? 0) / 2, y: n.position.y + (n.measured?.height ?? 0) / 2 })
            const hit = flow
              .getIntersectingNodes(node)
              .filter((n) => n.type === "market" || (n.type === "bubble" && (n.data as Bubble).item.platform === "perps"))
              .sort((a, b) => Math.hypot(centre(a).x - c.x, centre(a).y - c.y) - Math.hypot(centre(b).x - c.x, centre(b).y - c.y))[0]
            if (hit) link(node.id, hit.id)
            else if (node.type === "bubble") setNote("Drop it onto a perp bubble or a Polymarket market to link them.")
            setNodes(base.nodes)
          }}
          fitView
          fitViewOptions={{ padding: 0.15 }}
          colorMode="dark"
          minZoom={0.3}
        >
          <Background color="#1a2333" gap={22} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <p role="status" className="min-h-5 text-xs text-status-healthy" data-testid="map-status">
        {note || "Drag a spot bubble onto a perp to link a hedge pair, or onto a Polymarket market dragged in from the right panel."}
      </p>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="space-y-2 rounded-xl border border-border bg-background/40 p-3" aria-labelledby="links-title">
          <h4 id="links-title" className="flex items-center gap-1.5 text-sm font-medium">
            <Link2 className="size-4 text-accent" aria-hidden="true" /> Hedge pairs
            <Button type="button" size="sm" className="ml-auto h-7 rounded-full px-3 text-xs" onClick={autoLink} data-testid="auto-link">
              <Wand2 aria-hidden="true" /> Auto-link
            </Button>
          </h4>
          {links.length === 0 && <p className="text-xs text-muted-foreground">None yet. Auto-link pairs offsetting positions, or drag a spot bubble onto a perp.</p>}
          <ul className="space-y-1.5">
            {links.map((l) => {
              const spot = byId(l.spotId)!
              const s = "perpId" in l ? linkStats(spot, byId(l.perpId)!, threshold) : null
              return (
                <li key={l.spotId} className="flex items-center gap-2 rounded-lg bg-card/60 px-2.5 py-2 text-xs" data-testid="map-link">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{spot.coin} spot</span> ↔ {"perpId" in l ? `${byId(l.perpId)!.coin} perp` : `“${l.market.question}”`}
                    {s && (
                      <span className={`block font-figure ${s.drifted ? "text-status-drifting" : "text-muted-foreground"}`} data-testid="map-link-stats">
                        net exposure {formatUsd(s.netUsd)}
                        {s.driftPct !== null && ` · drift ${s.driftPct > 0 ? "+" : ""}${s.driftPct.toFixed(2)}%${s.drifted ? ` (over ${threshold}%)` : ""}`}
                      </span>
                    )}
                    {!s && "market" in l && (
                      <span className="block text-muted-foreground">
                        {l.market.outcome} {Math.round(l.market.price * 100)}% · you place it on Polymarket
                      </span>
                    )}
                  </span>
                  <button type="button" aria-label={`Unlink ${spot.coin}`} onClick={() => save(links.filter((x) => x !== l))} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-raised hover:text-foreground">
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
          <form
            className="flex flex-wrap items-center gap-2 border-t border-border pt-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (pick.spot && pick.target) link(pick.spot, pick.target)
            }}
          >
            <select aria-label="Spot position" value={pick.spot} onChange={(e) => setPick((p) => ({ ...p, spot: e.target.value }))} className="h-8 rounded-md border border-input bg-background px-2 text-xs" data-testid="link-spot">
              <option value="">Spot…</option>
              {spots.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.coin} spot{list.length > 1 ? ` (${names[i.address.toLowerCase()] ?? "wallet"})` : ""}
                </option>
              ))}
            </select>
            <select aria-label="Hedge with" value={pick.target} onChange={(e) => setPick((p) => ({ ...p, target: e.target.value }))} className="h-8 max-w-56 rounded-md border border-input bg-background px-2 text-xs" data-testid="link-target">
              <option value="">Hedge with…</option>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="outline" data-testid="link-submit">
              Link
            </Button>
          </form>
        </section>
        <section className="space-y-2 rounded-xl border border-border bg-background/40 p-3" aria-labelledby="context-title">
          <h4 id="context-title" className="flex items-center gap-1.5 text-sm font-medium">
            <Newspaper className="size-4 text-accent" aria-hidden="true" /> Context
          </h4>
          {context.length === 0 ? (
            <p className="text-xs text-muted-foreground">Drag a story or a market from the Signals panel onto the map.</p>
          ) : (
            <ul className="space-y-1.5" data-testid="map-context">
              {context.map((c) => (
                <li key={c.url} className="rounded-lg bg-card/60 px-2.5 py-2 text-xs">
                  <span className="text-muted-foreground">{c.sourceName}: </span>
                  {c.title}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

// The link map (Kompose-style): wallets → venues → positions as bubbles sized by value.
export default function LinkMap(props: MapProps) {
  return (
    <ReactFlowProvider>
      <MapView {...props} />
    </ReactFlowProvider>
  )
}
