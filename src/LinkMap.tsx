import { createContext, useContext, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent } from "react"
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { Link2, Newspaper, Trash2, Wand2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { BrandMark } from "@/BrandMark"
import { HedgePreviewPanel } from "@/HedgePreviewPanel"
import { formatUsd, groupLegs, liqDistancePct } from "@/lib/hedge"
import { clampCoverage, coverageOf, hedgePreview, hedgeWarnings } from "@/lib/hedgePreview"
import type { Portfolio } from "@/lib/hyperliquid"
import { loadPermissions } from "@/lib/permissions"
import { autoPairs, cleanLinks, linkStats, parseLinks, PLATFORM_LABEL, type Item, type Link } from "@/lib/portfolioModel"
import { parseSignal, SIGNAL_MIME, type MarketSignal } from "@/lib/signals/drop"
import type { AttachedSource } from "@/lib/signals/types"
import { demoSpotMids, fetchSpotMids } from "@/lib/spotPrices"
import { readWalletSession } from "@/lib/walletSession"

// Links are kept per wallet (or demo), like chats.
const linksKey = (demo: boolean) => `midbook.links.v1:${demo ? "demo" : (readWalletSession()?.address.toLowerCase() ?? "guest")}`

// open: left unhedged by the last Auto-link.
type Bubble = { item: Item; r: number; linked: boolean; open?: boolean }
type MarketData = { market: MarketSignal }
type BoxData = { title: string; sub: string; kind: "wallet" | "venue" }
type ArcData = { coverage: number | null; kind: "link" | "auto"; drifted: boolean }

const COL = { wallet: 0, venue: 220, position: 450, market: 1150 }
// A column with more bubbles than this wraps into two, and a pointer within this many px of a bubble snaps to it.
const WRAP_AT = 12
const SUB_COL = 150
const SNAP_PX = 16
const DRAG_START_PX = 4

// What the bubbles and boxes need to know about a pairing in progress (a drag or a selected spot).
type Pairing = {
  source: Item | null
  dragging: boolean
  overId: string | null
  onSpotPointerDown: (e: PointerEvent<HTMLElement>, item: Item) => void
  onSpotPointerMove: (e: PointerEvent<HTMLElement>) => void
  onSpotPointerUp: (e: PointerEvent<HTMLElement>) => void
  onPointerCancel: () => void
  // Enter, Space or a click on a spot (select it) or on a perp or market (pair with the selected spot).
  activate: (id: string) => void
  onArrow: (from: HTMLElement, key: string) => void
}
const PairingCtx = createContext<Pairing | null>(null)
const usePairing = () => useContext(PairingCtx)!

const KIND_TAG = { spot: "SPOT", long: "LONG", short: "SHORT" }
const BORDER = { spot: "border-solid", long: "border-dashed", short: "border-dotted" }

function BubbleNode({ data }: NodeProps<Node<Bubble>>) {
  const { item, r, linked, open } = data
  const pairing = usePairing()
  const isSpot = item.platform === "spot"
  const kind = isSpot ? "spot" : item.side
  const isSource = pairing.source?.id === item.id
  const isTarget = !isSpot && pairing.source !== null
  const sameAsset = isTarget && item.coin === pairing.source!.coin
  const hot = pairing.overId === item.id
  const dim = pairing.source !== null && !isSource && !isTarget
  const tone = item.side === "short" ? "from-[#3a2a10] to-[#2a1e0c] border-status-drifting/50" : "from-[#0f2f28] to-[#0b221d] border-status-healthy/50"
  const ring = isSource
    ? "ring-4 ring-accent"
    : hot
      ? sameAsset
        ? "scale-110 shadow-[0_0_24px_var(--color-accent)] ring-4 ring-accent/60"
        : "scale-105 ring-2 ring-accent/70"
      : sameAsset
        ? "ring-4 ring-accent/60"
        : isTarget
          ? "ring-1 ring-accent/40"
          : linked
            ? "ring-2 ring-accent/70"
            : ""
  const value = item.valueUsd === null ? "—" : formatUsd(item.valueUsd).replace(/\.\d\d$/, "")
  return (
    <div
      className={`relative grid place-items-center rounded-full border-2 bg-gradient-to-br text-center shadow-lg transition-[opacity,transform,box-shadow] select-none ${BORDER[kind]} ${tone} ${ring} ${dim ? "opacity-40" : ""} ${open ? "outline-2 outline-offset-4 outline-dashed outline-status-breached" : ""} ${isSpot ? `nodrag nopan ${pairing.dragging ? "cursor-grabbing" : "cursor-grab"}` : isTarget ? "cursor-pointer" : ""}`}
      data-open={open ? "true" : undefined}
      data-map-id={item.id}
      data-map-target={isSpot ? undefined : "true"}
      style={{ width: r * 2, height: r * 2, touchAction: isSpot ? "none" : undefined }}
      data-testid={`map-node-${item.id}`}
      title={`${item.coin} ${isSpot ? "spot" : `perp ${item.side}`} · ${item.valueUsd === null ? "no price" : formatUsd(item.valueUsd)}`}
      role="button"
      tabIndex={pairing.source !== null && !isSource && !isTarget ? -1 : 0}
      aria-label={`${item.coin} ${isSpot ? "spot" : `perp ${item.side}`}, ${item.valueUsd === null ? "no price" : formatUsd(item.valueUsd).replace(/\.\d\d$/, "")}`}
      aria-pressed={isSpot ? isSource : undefined}
      onPointerDown={isSpot ? (e) => pairing.onSpotPointerDown(e, item) : undefined}
      onPointerMove={isSpot ? pairing.onSpotPointerMove : undefined}
      onPointerUp={isSpot ? pairing.onSpotPointerUp : undefined}
      onPointerCancel={isSpot ? pairing.onPointerCancel : undefined}
      onClick={isSpot ? undefined : () => pairing.activate(item.id)}
      onKeyDown={(e: KeyboardEvent<HTMLElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          pairing.activate(item.id)
        } else if (e.key.startsWith("Arrow")) {
          e.preventDefault()
          pairing.onArrow(e.currentTarget, e.key)
        }
      }}
    >
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      {r >= 30 && <BrandMark id="hyperliquid" className="absolute -top-1 -right-1 size-4 rounded-full" />}
      <div className="leading-tight">
        <div className="text-xs font-semibold">{item.coin}</div>
        {r >= 26 && <div className="text-[9px] font-medium tracking-wide text-muted-foreground">{KIND_TAG[kind]}</div>}
        {r >= 36 && <div className="font-figure text-[10px]">{value}</div>}
      </div>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  )
}

function BoxNode({ data }: NodeProps<Node<BoxData>>) {
  const dim = usePairing().source !== null
  return (
    <div className={`min-w-36 rounded-xl border px-3 py-2 text-xs shadow transition-opacity ${dim ? "opacity-40" : ""} ${data.kind === "wallet" ? "border-accent/40 bg-card" : "border-border bg-background"}`}>
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="font-semibold">{data.title}</div>
      <div className="text-muted-foreground">{data.sub}</div>
      <Handle type="source" position={Position.Right} className="!opacity-0" />
    </div>
  )
}

function MarketNode({ id, data }: NodeProps<Node<MarketData>>) {
  const pairing = usePairing()
  const isTarget = pairing.source !== null
  return (
    <div
      className={`w-48 rounded-xl border border-[#2E5CFF]/60 bg-[#0d1733] px-3 py-2 text-xs shadow transition-shadow ${pairing.overId === id ? "ring-2 ring-accent/70" : isTarget ? "ring-1 ring-accent/40" : ""}`}
      data-testid="map-market"
      data-map-id={id}
      data-map-target="true"
      role="button"
      tabIndex={0}
      aria-label={`Polymarket: ${data.market.question}`}
      onClick={() => pairing.activate(id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          pairing.activate(id)
        }
      }}
    >
      <Handle type="target" position={Position.Left} className="!opacity-0" />
      <div className="text-[10px] text-[#8fa6ff]">Polymarket · preview</div>
      <div className="font-medium">{data.market.question}</div>
      <div className="font-figure text-muted-foreground">
        {data.market.outcome} {Math.round(data.market.price * 100)}%
      </div>
    </div>
  )
}

// A hedged pair: a quadratic arc from the spot bubble to the perp bubble, labelled with how much of the spot it covers.
function HedgeEdge({ sourceX, sourceY, targetX, targetY, data }: EdgeProps<Edge<ArcData>>) {
  const { coverage, kind, drifted } = data!
  const cx = (sourceX + targetX) / 2
  const cy = (sourceY + targetY) / 2 - 40
  const stroke = kind === "auto" ? "#4b5b78" : drifted ? "#f5a524" : "#6E8BFF"
  return (
    <>
      <BaseEdge path={`M${sourceX},${sourceY} Q${cx},${cy} ${targetX},${targetY}`} style={{ stroke, strokeWidth: kind === "auto" ? 1.5 : 2, strokeDasharray: kind === "auto" ? "4 4" : undefined }} />
      <EdgeLabelRenderer>
        <div
          className="pointer-events-none absolute rounded bg-[#111b2b] px-1.5 py-0.5 text-[10px]"
          style={{ transform: `translate(-50%, -50%) translate(${(sourceX + 2 * cx + targetX) / 4}px, ${(sourceY + 2 * cy + targetY) / 4}px)`, color: stroke === "#4b5b78" ? "#8b99ae" : "#e8eef6" }}
          data-testid="map-arc-label"
          data-arc={kind}
        >
          {coverage === null ? "—" : `${Math.round(coverage)}%`} covered{kind === "auto" ? " · auto pair" : ""}
        </div>
      </EdgeLabelRenderer>
    </>
  )
}

const nodeTypes = { bubble: BubbleNode, box: BoxNode, market: MarketNode }
const edgeTypes = { hedge: HedgeEdge }

const hedgeEdge = (id: string, spot: Item, perp: Item, kind: ArcData["kind"], drifted: boolean): Edge<ArcData> => ({
  id,
  type: "hedge",
  source: spot.id,
  target: perp.id,
  data: { coverage: coverageOf(spot, perp), kind, drifted },
})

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
      const subs = xs.length > WRAP_AT ? 2 : 1
      const ys = Array<number>(subs).fill(top)
      xs.forEach((i, k) => {
        const sub = k % subs
        const r = Math.min(64, Math.max(22, 22 + 42 * Math.sqrt((i.valueUsd ?? 0) / max)))
        nodes.push({ id: i.id, type: "bubble", position: { x: colX[p] + sub * SUB_COL + (40 - r), y: ys[sub] }, data: { item: i, r, linked: linked.has(i.id) } })
        edges.push({ id: `${vid}->${i.id}`, source: vid, target: i.id, style: { stroke: "#2a3a55" } })
        ys[sub] += r * 2 + 14
      })
      colY[p] = Math.max(...ys)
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
      if (spot && perp && !links.some((x) => x.spotId === spot.id)) edges.push(hedgeEdge(`auto:${spot.id}`, spot, perp, "auto", false))
    }
  }
  return { nodes, edges }
}

// Spot mids for the preview's basis: the live public book, refreshed every 30 s while the tab is visible. Demo has a fixed set.
function useSpotMids(demo: boolean, list: { portfolio: Portfolio }[]): Record<string, number> {
  const [live, setLive] = useState<Record<string, number>>({})
  useEffect(() => {
    if (demo) return
    const ctrl = new AbortController()
    const load = () => {
      if (document.visibilityState === "visible") void fetchSpotMids(ctrl.signal).then((mids) => !ctrl.signal.aborted && setLive(mids))
    }
    load()
    const timer = setInterval(load, 30_000)
    return () => {
      ctrl.abort()
      clearInterval(timer)
    }
  }, [demo])
  const demoMids = useMemo(() => demoSpotMids(Object.assign({}, ...list.map((w) => w.portfolio.markets))), [list])
  return demo ? demoMids : live
}

type MapProps = { items: Item[]; list: { address: string; portfolio: Portfolio }[]; demo: boolean; names: Record<string, string> }

function MapView({ items, list, demo, names }: MapProps) {
  const key = linksKey(demo)
  const [links, setLinks] = useState<Link[]>(() => cleanLinks(parseLinks(localStorage.getItem(key)), items))
  const [markets, setMarkets] = useState<MarketSignal[]>(() => links.flatMap((l) => ("market" in l ? [l.market] : [])))
  const [context, setContext] = useState<AttachedSource[]>([])
  const [note, setNote] = useState("")
  const [unhedged, setUnhedged] = useState<Set<string>>(new Set())
  // The spot being paired (selected, or being dragged), and the rubber band while it is dragged.
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [band, setBand] = useState<{ from: { x: number; y: number }; to: { x: number; y: number }; overId: string | null; invalid: boolean } | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const press = useRef<{ id: string; x: number; y: number; dragging: boolean } | null>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const threshold = loadPermissions().driftPct
  const base = useMemo(() => layout(items, list, markets, links, demo, names), [items, list, markets, links, demo, names])
  const [nodes, setNodes, onNodesChange] = useNodesState(base.nodes)
  useEffect(() => setNodes(base.nodes), [base, setNodes])
  const spotMids = useSpotMids(demo, list)

  const save = (next: Link[]) => {
    setLinks(next)
    localStorage.setItem(key, JSON.stringify(next))
  }
  const byId = (id: string) => items.find((i) => i.id === id)
  const source = sourceId ? (byId(sourceId) ?? null) : null
  const bubbleEl = (id: string) => [...(canvas.current?.querySelectorAll<HTMLElement>("[data-map-id]") ?? [])].find((el) => el.dataset.mapId === id)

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
      setPreviewId(spotId)
      setNote(`Linked ${spot.coin} spot to the ${perp.coin} perp.`)
    } else if (market) {
      save([...links.filter((l) => l.spotId !== spotId), { spotId, market }])
      setPreviewId(null)
      setNote(`Linked ${spot.coin} spot to “${market.question}”.`)
    }
  }

  function cancelPairing(message?: string) {
    press.current = null
    setSourceId(null)
    setBand(null)
    setNote(message ?? "")
  }

  // Esc cancels a drag or a selection.
  useEffect(() => {
    if (!sourceId) return
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && cancelPairing("Pairing cancelled.")
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  // The nearest bubble or market under the pointer (within SNAP_PX of a bubble's edge), and whether it is a drop target.
  function hitAt(x: number, y: number, skip: string): { id: string; valid: boolean } | null {
    let best: { id: string; valid: boolean; d: number } | null = null
    for (const el of canvas.current?.querySelectorAll<HTMLElement>("[data-map-id]") ?? []) {
      const id = el.dataset.mapId!
      if (id === skip) continue
      const b = el.getBoundingClientRect()
      const d = Math.hypot(x - (b.left + b.width / 2), y - (b.top + b.height / 2))
      const inside = id.startsWith("m:") ? x >= b.left && x <= b.right && y >= b.top && y <= b.bottom : d <= b.width / 2 + SNAP_PX
      if (inside && (!best || d < best.d)) best = { id, valid: el.dataset.mapTarget === "true", d }
    }
    return best
  }

  const pairing: Pairing = {
    source,
    dragging: band !== null,
    overId: band?.overId ?? null,
    onSpotPointerDown(e, item) {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      press.current = { id: item.id, x: e.clientX, y: e.clientY, dragging: false }
    },
    onSpotPointerMove(e) {
      const p = press.current
      if (!p || (!p.dragging && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_START_PX)) return
      p.dragging = true
      const rect = canvas.current!.getBoundingClientRect()
      const b = e.currentTarget.getBoundingClientRect()
      const hit = hitAt(e.clientX, e.clientY, p.id)
      setSourceId(p.id)
      setBand({ from: { x: b.left + b.width / 2 - rect.left, y: b.top + b.height / 2 - rect.top }, to: { x: e.clientX - rect.left, y: e.clientY - rect.top }, overId: hit?.valid ? hit.id : null, invalid: hit !== null && !hit.valid })
    },
    onSpotPointerUp(e) {
      const p = press.current
      press.current = null
      if (!p) return
      const spot = byId(p.id)!
      if (!p.dragging) {
        // A click or tap: select the spot, or clear it when it is already selected.
        setSourceId(sourceId === p.id ? null : p.id)
        setNote(sourceId === p.id ? "" : `Pick a perp to hedge ${spot.coin} spot.`)
        return
      }
      const hit = hitAt(e.clientX, e.clientY, p.id)
      setSourceId(null)
      setBand(null)
      if (hit?.valid) link(p.id, hit.id)
      else setNote("Drop it onto a perp bubble to preview a hedge.")
    },
    onPointerCancel: () => cancelPairing("Pairing cancelled."),
    activate(id) {
      const item = byId(id)
      if (item?.platform === "spot") {
        setSourceId(sourceId === id ? null : id)
        setNote(sourceId === id ? "" : `Pick a perp to hedge ${item.coin} spot.`)
      } else if (sourceId) {
        link(sourceId, id)
        setSourceId(null)
      } else setNote("Pick a spot position first, then a perp to hedge it with.")
    },
    onArrow(from, k) {
      const f = from.getBoundingClientRect()
      const [fx, fy] = [f.left + f.width / 2, f.top + f.height / 2]
      const next = [...(canvas.current?.querySelectorAll<HTMLElement>("[data-map-id]") ?? [])]
        .filter((el) => el !== from)
        .map((el) => {
          const b = el.getBoundingClientRect()
          return { el, dx: b.left + b.width / 2 - fx, dy: b.top + b.height / 2 - fy }
        })
        .filter(({ dx, dy }) => (k === "ArrowRight" ? dx > 0 && dx >= Math.abs(dy) : k === "ArrowLeft" ? dx < 0 && -dx >= Math.abs(dy) : k === "ArrowDown" ? dy > 0 && dy >= Math.abs(dx) : k === "ArrowUp" && dy < 0 && -dy >= Math.abs(dx)))
        .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0]
      next?.el.focus({ preventScroll: true })
    },
  }

  const edges: Edge[] = [
    ...base.edges,
    ...links.map((l): Edge => {
      const spot = byId(l.spotId)!
      if ("perpId" in l) {
        const perp = byId(l.perpId)!
        return hedgeEdge(`link:${l.spotId}`, spot, perp, "link", linkStats(spot, perp, threshold).drifted)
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

  // The open preview: its link must still be a perp link, and the perp must have a market price.
  const previewLink = links.find((l): l is Extract<Link, { perpId: string }> => l.spotId === previewId && "perpId" in l)
  const previewSpot = previewLink ? byId(previewLink.spotId) : undefined
  const previewPerp = previewLink && byId(previewLink.perpId)
  const previewWallet = previewSpot && list.find((w) => w.address === previewSpot.address)
  const previewMarket = previewPerp && [previewWallet, ...list].map((w) => w?.portfolio.markets[previewPerp.coin]).find((m) => m)
  const preview = previewLink && previewSpot && previewPerp && previewMarket ? { link: previewLink, spot: previewSpot, perp: previewPerp, market: previewMarket } : null
  const coveragePct = preview ? clampCoverage(preview.link.coveragePct ?? 100) : 100
  const previewModel = preview && hedgePreview({ spot: preview.spot, perp: preview.perp, market: preview.market, spotMid: spotMids[preview.spot.coin] ?? null, coveragePct })
  const liqPx = preview && list.find((w) => w.address === preview.perp.address)?.portfolio.positions.find((x) => x.coin === preview.perp.coin)?.liquidationPx

  function closePreview() {
    const id = previewId
    setPreviewId(null)
    if (id) setTimeout(() => bubbleEl(id)?.focus({ preventScroll: true }))
  }

  const spots = items.filter((i) => i.platform === "spot")
  const hasPerp = items.some((i) => i.platform === "perps")
  const targets = [...items.filter((i) => i.platform === "perps").map((i) => ({ id: i.id, label: `${i.coin} perp ${i.side}` })), ...markets.map((m) => ({ id: `m:${m.question}`, label: `Polymarket: ${m.question}` }))]
  const [pick, setPick] = useState({ spot: "", target: "" })

  return (
    <div className="space-y-3" data-testid="link-map">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div
          ref={canvas}
          className="relative h-[420px] min-w-0 overflow-hidden rounded-xl border border-border bg-[#080c11] md:h-[520px]"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(SIGNAL_MIME)) {
              e.preventDefault()
              e.dataTransfer.dropEffect = "copy"
            }
          }}
          onDrop={onDrop}
          data-testid="map-canvas"
        >
          <PairingCtx.Provider value={pairing}>
            <ReactFlow
              nodes={unhedged.size ? nodes.map((n) => (n.type === "bubble" && unhedged.has(n.id) ? { ...n, data: { ...n.data, open: true } } : n)) : nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onPaneClick={() => sourceId && cancelPairing()}
              nodesDraggable={false}
              nodesFocusable={false}
              elementsSelectable={false}
              fitView
              fitViewOptions={{ padding: 0.15 }}
              colorMode="dark"
              minZoom={0.3}
            >
              <Background color="#1a2333" gap={22} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </PairingCtx.Provider>
          {band && (
            <svg className="pointer-events-none absolute inset-0 z-10 size-full" aria-hidden="true">
              <line x1={band.from.x} y1={band.from.y} x2={band.to.x} y2={band.to.y} stroke={band.invalid ? "#f5a524" : "#6E8BFF"} strokeWidth={3} strokeDasharray="6 5" strokeLinecap="round" data-testid="map-rubber-band" />
            </svg>
          )}
        </div>
        {preview && previewModel && (
          <HedgePreviewPanel
            spot={preview.spot}
            perp={preview.perp}
            preview={previewModel}
            warnings={hedgeWarnings(previewModel, { spot: preview.spot, perp: preview.perp, coveragePct, liqDistancePct: liqDistancePct(liqPx == null ? null : Number(liqPx), preview.market.markPx) })}
            coveragePct={coveragePct}
            demo={demo}
            onCoverage={(v) => save(links.map((l) => (l === preview.link ? { ...l, coveragePct: v } : l)))}
            onUnlink={() => {
              save(links.filter((l) => l !== preview.link))
              setPreviewId(null)
              setNote(`Unlinked ${preview.spot.coin}.`)
            }}
            onClose={closePreview}
          />
        )}
        {!preview && (
          <aside className="hidden rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground lg:block" data-testid="hedge-preview-empty">
            <h4 className="text-sm font-medium text-foreground">Hedge preview</h4>
            <p className="mt-1">Pair a spot bubble with a perp to see the basis, funding, net delta and carry, and to size the short.</p>
          </aside>
        )}
      </div>
      <p role="status" className="min-h-5 text-xs text-status-healthy" data-testid="map-status">
        {note || (hasPerp ? "Drag a spot bubble onto a perp to preview a hedge, or tap a spot then a perp. A Polymarket market dragged in from the right panel is a target too." : "Add a perp position to preview hedges.")}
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
                  {"perpId" in l && (
                    <button type="button" onClick={() => setPreviewId(l.spotId)} aria-label={`Preview ${spot.coin} hedge`} className="rounded-md px-2 py-1 text-muted-foreground hover:bg-raised hover:text-foreground" data-testid="map-link-preview">
                      Preview
                    </button>
                  )}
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
