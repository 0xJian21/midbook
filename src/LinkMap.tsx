import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type DragEvent, type KeyboardEvent, type PointerEvent } from "react"
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { ChevronRight, TriangleAlert } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { HedgePreviewPanel } from "@/HedgePreviewPanel"
import { LegendToolbar, PairsToolbar, ZoomPill } from "@/LinkMapChrome"
import { shortAddress } from "@/lib/format"
import { formatUsd, groupLegs, liqDistancePct } from "@/lib/hedge"
import { clampCoverage, coverageOf, hedgePreview, hedgeWarnings } from "@/lib/hedgePreview"
import type { Portfolio } from "@/lib/hyperliquid"
import { loadPermissions } from "@/lib/permissions"
import { autoPairs, cleanLinks, linkStats, parseLinks, PLATFORM_LABEL, type Item, type Link } from "@/lib/portfolioModel"
import { parseSignal, SIGNAL_MIME, type MarketSignal } from "@/lib/signals/drop"
import { demoSpotMids, fetchSpotMids } from "@/lib/spotPrices"
import { readWalletSession } from "@/lib/walletSession"

// Links are kept per wallet (or demo), like chats.
const linksKey = (demo: boolean) => `midbook.links.v1:${demo ? "demo" : (readWalletSession()?.address.toLowerCase() ?? "guest")}`
// Set after the first hedge is linked: the how-to line then stays out of the way.
const SEEN_KEY = "midbook.map.linked.v1"

const useMedia = (query: string) =>
  useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(query)
      m.addEventListener("change", notify)
      return () => m.removeEventListener("change", notify)
    },
    () => window.matchMedia(query).matches,
  )

// open: left unhedged by the last Auto-link. pair: the hedge this bubble is part of, if any.
type Bubble = { item: Item; r: number; linked: boolean; open?: boolean; pair: { coverage: number | null; drifted: boolean } | null }
type MarketData = { market: MarketSignal }
type BoxData = { title: string; sub: string; kind: "wallet" | "venue" }
type ArcData = { label: string; kind: "link" | "auto" | "market"; drifted: boolean; fresh: boolean; spotId: string }

const COL = { venue: 200, position: 440, perps: 700, market: 1000 }
// A column with more bubbles than this wraps into two, and a pointer within this many px of a bubble snaps to it.
const WRAP_AT = 12
const SUB_COL = 150
const SNAP_PX = 16
const DRAG_START_PX = 4
// Bubbles per line in the phone layout (spot row on top, shorts row below).
const PER_LINE = 4
const GAP = 16
const FIT_PADDING = { desktop: 0.12, phone: 0.06 }

// Diameter in px: proportional by area between 56 and 120, never under the readable minimum.
const diameter = (value: number | null, max: number, min: number) => Math.min(120, Math.max(min, 56 + 64 * Math.sqrt((value ?? 0) / max)))

// What the bubbles and boxes need to know about a pairing in progress (a drag or a selected spot).
type Pairing = {
  source: Item | null
  dragging: boolean
  overId: string | null
  invalidId: string | null
  onSpotPointerDown: (e: PointerEvent<HTMLElement>, item: Item) => void
  onSpotPointerMove: (e: PointerEvent<HTMLElement>) => void
  onSpotPointerUp: (e: PointerEvent<HTMLElement>) => void
  onPointerCancel: () => void
  // Enter, Space or a click on a spot (select it) or on a perp or market (pair with the selected spot).
  activate: (id: string) => void
  onArrow: (from: HTMLElement, key: string) => void
  openPair: (spotId: string) => void
}
const PairingCtx = createContext<Pairing | null>(null)
const usePairing = () => useContext(PairingCtx)!

const KIND_TAG = { spot: "SPOT", long: "LONG", short: "SHORT" }
const SELECTED = "shadow-[0_0_0_2px_var(--color-accent),0_0_0_8px_color-mix(in_srgb,var(--color-accent)_25%,transparent)]"

function BubbleNode({ data }: NodeProps<Node<Bubble>>) {
  const { item, r, linked, open, pair } = data
  const pairing = usePairing()
  const isSpot = item.platform === "spot"
  const kind = isSpot ? "spot" : item.side
  const isSource = pairing.source?.id === item.id
  const isTarget = !isSpot && pairing.source !== null
  const sameAsset = isTarget && item.coin === pairing.source!.coin
  const hot = pairing.overId === item.id
  const invalid = pairing.invalidId === item.id
  const dim = pairing.source !== null && !isSource && !isTarget
  const d = r * 2
  const arcR = r + 4
  const circ = 2 * Math.PI * arcR
  const arcFill = pair?.coverage == null ? 0 : Math.min(1, pair.coverage / 100)
  const state = isSource ? "source" : hot ? "hot" : invalid ? "invalid" : isTarget ? "target" : linked ? "linked" : "idle"
  const ring = isSource
    ? SELECTED
    : hot
      ? "animate-drop-pulse scale-105"
      : sameAsset
        ? "shadow-[0_0_0_2px_color-mix(in_srgb,var(--color-accent)_60%,transparent)]"
        : isTarget
          ? "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]"
          : linked
            ? "shadow-[0_0_0_2px_color-mix(in_srgb,var(--color-accent)_50%,transparent)]"
            : ""
  const value = item.valueUsd === null ? "—" : formatUsd(item.valueUsd).replace(/\.\d\d$/, "")
  const tag = `${item.coin} ${isSpot ? "spot" : `perp ${item.side}`}`
  return (
    <div
      className={`group/bubble relative grid place-items-center rounded-full text-center transition-[opacity,transform,box-shadow] outline-none select-none hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${ring} ${invalid ? "animate-shake" : ""} ${dim ? "opacity-40" : ""} ${isSpot ? `nodrag nopan ${pairing.dragging ? "cursor-grabbing" : "cursor-grab"}` : isTarget ? "cursor-pointer" : ""}`}
      data-open={open ? "true" : undefined}
      data-state={state}
      data-map-id={item.id}
      data-map-target={isSpot ? undefined : "true"}
      style={{ width: d, height: d, touchAction: isSpot ? "none" : undefined, background: "radial-gradient(circle at 35% 30%, rgba(232,238,246,0.10), rgba(17,27,43,0.9) 60%), var(--color-panel)", boxShadow: "inset 0 0 0 1px rgba(232,238,246,0.10)" }}
      data-testid={`map-node-${item.id}`}
      title={`${tag} · ${item.valueUsd === null ? "no price" : formatUsd(item.valueUsd)}`}
      role="button"
      tabIndex={pairing.source !== null && !isSource && !isTarget ? -1 : 0}
      aria-label={`${tag}, ${item.valueUsd === null ? "no price" : formatUsd(item.valueUsd).replace(/\.\d\d$/, "")}`}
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
      <svg className="pointer-events-none absolute -top-2 -left-2" width={d + 16} height={d + 16} viewBox={`-8 -8 ${d + 16} ${d + 16}`} aria-hidden="true">
        <circle cx={r} cy={r} r={r - 1.5} fill="none" strokeWidth={3} strokeDasharray={kind === "short" ? "4 3" : undefined} className={isSpot || kind === "long" ? "stroke-long" : "stroke-short"} />
        {pair && (
          <>
            <circle cx={r} cy={r} r={arcR} fill="none" strokeWidth={2} className="stroke-hairline" />
            <circle cx={r} cy={r} r={arcR} fill="none" strokeWidth={2} strokeLinecap="round" strokeDasharray={`${circ * arcFill} ${circ}`} transform={`rotate(-90 ${r} ${r})`} className={pair.drifted ? "stroke-status-drifting" : "stroke-long"} data-testid={`map-arc-${item.id}`} data-drifted={pair.drifted ? "true" : undefined} />
          </>
        )}
        {open && <circle cx={r} cy={r} r={r + 7} fill="none" strokeWidth={2} strokeDasharray="4 4" className="stroke-status-breached" />}
      </svg>
      {pair?.drifted && (
        <span className="absolute grid size-4 place-items-center rounded-full bg-status-drifting-bg text-status-drifting" style={{ left: r + arcR * Math.sin(Math.PI / 3) - 8, top: r - arcR * Math.cos(Math.PI / 3) - 8 }} data-testid="map-drift-dot">
          <TriangleAlert className="size-2.5" aria-hidden="true" />
        </span>
      )}
      <Handle type="target" position={Position.Left} isConnectable={false} className="!size-4 !border-0 !bg-transparent !opacity-0" />
      <div className="relative">
        <div className="text-[13px] leading-4 font-semibold text-foreground" data-label="symbol">{item.coin}</div>
        {r > 36 && <div className="text-[10px] leading-3 font-medium tracking-wide text-muted-foreground uppercase">{KIND_TAG[kind]}</div>}
        <div className="font-figure text-[12px] leading-4 tabular-nums text-foreground" data-label="value">{value}</div>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} className="!size-4 !border-0 !bg-transparent !opacity-0" />
      {isSpot && <ChevronRight className="pointer-events-none absolute top-1/2 -right-1 size-3.5 -translate-y-1/2 text-accent opacity-0 group-hover/bubble:opacity-100 group-focus-visible/bubble:opacity-100" aria-hidden="true" />}
      {invalid && (
        <span role="tooltip" className="absolute -top-9 left-1/2 -translate-x-1/2 rounded-md bg-status-breached-bg px-2 py-1 text-meta whitespace-nowrap text-status-breached" data-testid="map-invalid-tip">
          Can't pair two longs
        </span>
      )}
    </div>
  )
}

// A source rail chip: where a position comes from.
function BoxNode({ data }: NodeProps<Node<BoxData>>) {
  const dim = usePairing().source !== null
  return (
    <div className={`surface-hairline flex h-10 w-40 items-center gap-2 rounded-lg bg-panel px-2 transition-opacity motion-reduce:transition-none ${dim ? "opacity-40" : ""}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      {data.kind === "venue" && <BrandMark id="hyperliquid" className="size-5 rounded-md" />}
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[12px] font-medium">{data.title}</div>
        <div className="truncate text-[11px] text-muted-foreground">{data.sub}</div>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} className="!opacity-0" />
    </div>
  )
}

function MarketNode({ id, data }: NodeProps<Node<MarketData>>) {
  const pairing = usePairing()
  const isTarget = pairing.source !== null
  return (
    <div
      className={`surface-hairline w-48 rounded-xl border-info/60 bg-panel px-3 py-2 text-xs transition-shadow motion-reduce:transition-none ${pairing.overId === id ? "shadow-[0_0_0_2px_var(--color-accent)]" : isTarget ? "shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-accent)_40%,transparent)]" : ""}`}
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
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      <div className="text-[11px] text-info">Polymarket · preview</div>
      <div className="font-medium">{data.market.question}</div>
      <div className="font-figure text-muted-foreground">
        {data.market.outcome} {Math.round(data.market.price * 100)}%
      </div>
    </div>
  )
}

// A hedged pair: a curve from the spot bubble to the perp bubble with a pill saying how much of the spot it covers.
function HedgeEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<ArcData>>) {
  const { label, kind, drifted, fresh, spotId } = data!
  const pairing = usePairing()
  const zoom = useStore((s) => s.transform[2])
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  const stroke = kind === "market" ? "var(--color-info)" : kind === "auto" ? "var(--color-snapshot-label)" : drifted ? "var(--color-status-drifting)" : "var(--color-accent)"
  const dashed = kind !== "link"
  return (
    <>
      <BaseEdge path={path} style={{ stroke, strokeWidth: 2, strokeOpacity: kind === "auto" ? 0.6 : 1, strokeDasharray: dashed ? "6 6" : undefined }} />
      {fresh && <path d={path} fill="none" strokeWidth={2} strokeDasharray="6 10" strokeLinecap="round" className="animate-march stroke-foreground/80 motion-reduce:hidden" data-testid="map-march" />}
      {zoom >= 0.7 && (
        <EdgeLabelRenderer>
          <div
            className={`nodrag nopan absolute flex h-[22px] items-center rounded-full border border-foreground/10 bg-raised px-2 font-figure text-[11px] leading-[14px] whitespace-nowrap ${kind === "auto" ? "pointer-events-none text-muted-foreground" : "pointer-events-auto text-foreground"} ${drifted ? "text-status-drifting" : ""}`}
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}
            data-testid="map-arc-label"
            data-arc={kind}
          >
            {kind === "link" ? (
              <button type="button" onClick={() => pairing.openPair(spotId)} className="cursor-pointer outline-none focus-visible:underline" aria-label={`Open ${label} hedge`}>
                {label}
              </button>
            ) : (
              label
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

const nodeTypes = { bubble: BubbleNode, box: BoxNode, market: MarketNode }
const edgeTypes = { hedge: HedgeEdge }

const hedgeLabel = (kind: ArcData["kind"], coverage: number | null) => {
  if (coverage === null) return "—"
  const c = Math.round(coverage)
  return kind === "auto" ? `Suggested · ${c}%` : c === 100 ? "100%" : `${c}%`
}

const hedgeEdge = (id: string, spot: Item, perp: Item, kind: "link" | "auto", drifted: boolean, fresh: boolean): Edge<ArcData> => {
  const coverage = coverageOf(spot, perp)
  const gap = coverage === null ? 0 : Math.round(Math.abs(100 - coverage))
  const label = kind === "link" && drifted && coverage !== null ? `${Math.round(coverage)}% · △ ${gap}% ${coverage < 100 ? "under" : "over"}` : hedgeLabel(kind, coverage)
  return { id, type: "hedge", source: spot.id, target: perp.id, data: { label, kind, drifted, fresh, spotId: spot.id } }
}

type LayoutIn = { items: Item[]; list: { address: string; portfolio: Portfolio }[]; markets: MarketSignal[]; links: Link[]; demo: boolean; names: Record<string, string>; vertical: boolean; provenance: boolean; threshold: number }

function layout({ items, list, markets, links, demo, names, vertical, provenance, threshold }: LayoutIn): { nodes: Node[]; edges: Edge[] } {
  const min = vertical ? 64 : 72
  const max = Math.max(1, ...items.map((i) => i.valueUsd ?? 0))
  const linked = new Set(links.flatMap((l) => ["perpId" in l ? [l.spotId, l.perpId] : [l.spotId]].flat()))
  const nodes: Node[] = []
  const edges: Edge[] = []

  // Hedge pairs: the ones the user linked, and the offsetting ones nobody has linked yet (suggested, dashed).
  const pairs: { spot: Item; perp: Item; kind: "link" | "auto" }[] = []
  for (const l of links) {
    const spot = items.find((i) => i.id === l.spotId)
    const perp = "perpId" in l ? items.find((i) => i.id === l.perpId) : undefined
    if (spot && perp) pairs.push({ spot, perp, kind: "link" })
  }
  for (const l of list) {
    for (const g of groupLegs(l.portfolio.positions, l.portfolio.balances, l.portfolio.markets).filter((g) => g.hedged)) {
      const spot = items.find((i) => i.address === l.address && i.platform === "spot" && i.coin === g.underlying)
      const perp = items.find((i) => i.address === l.address && i.platform === "perps" && i.coin === g.underlying)
      if (spot && perp && !links.some((x) => x.spotId === spot.id)) pairs.push({ spot, perp, kind: "auto" })
    }
  }
  const pairOf = new Map<string, Bubble["pair"]>()
  for (const { spot, perp } of pairs) {
    const info = { coverage: coverageOf(spot, perp), drifted: linkStats(spot, perp, threshold).drifted }
    pairOf.set(spot.id, info)
    pairOf.set(perp.id, info)
  }
  const bubble = (i: Item, x: number, y: number, r: number): Node => ({ id: i.id, type: "bubble", position: { x, y }, data: { item: i, r, linked: linked.has(i.id), pair: pairOf.get(i.id) ?? null } satisfies Bubble })

  if (vertical) {
    // Spot row on top, shorts below; no source rail.
    let y = 0
    for (const p of ["spot", "perps"] as const) {
      let x = 0
      let rowH = 0
      let n = 0
      for (const i of items.filter((i) => i.platform === p)) {
        if (n === PER_LINE) [x, y, rowH, n] = [0, y + rowH + GAP, 0, 0]
        const d = diameter(i.valueUsd, max, min)
        nodes.push(bubble(i, x, y, d / 2))
        x += d + GAP
        rowH = Math.max(rowH, d)
        n++
      }
      y += rowH + GAP * 3
    }
  } else {
    // Wallets, then venues, then spot bubbles and perp bubbles in their own columns, so a link reads left to right.
    const colX = { spot: COL.position, perps: COL.perps } as Record<string, number>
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
          const r = diameter(i.valueUsd, max, min) / 2
          nodes.push(bubble(i, colX[p] + sub * SUB_COL + (60 - r), ys[sub], r))
          if (provenance) edges.push({ id: `${vid}->${i.id}`, source: vid, target: i.id, type: "smoothstep", style: { stroke: "var(--color-snapshot-label)", strokeOpacity: 0.28 } })
          ys[sub] += r * 2 + GAP
        })
        colY[p] = Math.max(...ys)
        const vy = (top + colY[p]) / 2 - 20 + (p === "perps" ? 30 : -30)
        venueYs.push(vy)
        if (provenance) {
          nodes.push({ id: vid, type: "box", position: { x: COL.venue, y: vy }, data: { title: `Hyperliquid ${p === "spot" ? "spot" : "perps"}`, sub: PLATFORM_LABEL[p], kind: "venue" }, draggable: false })
          edges.push({ id: `${wid}->${vid}`, source: wid, target: vid, type: "smoothstep", style: { stroke: "var(--color-snapshot-label)", strokeOpacity: 0.28 } })
        }
      }
      if (provenance) {
        const mid = venueYs.length ? venueYs.reduce((a, b) => a + b, 0) / venueYs.length : start
        nodes.push({
          id: wid,
          type: "box",
          position: { x: 0, y: mid },
          data: { title: demo ? "Sample wallet" : (names[w.address.toLowerCase()] ?? `Wallet ${wi + 1}`), sub: w.address.startsWith("0x") ? shortAddress(w.address) : "Wallet", kind: "wallet" },
          draggable: false,
        })
      }
      wy = Math.max(colY.spot, colY.perps) + 40
    })
  }
  markets.forEach((m, k) => nodes.push({ id: `m:${m.question}`, type: "market", position: { x: vertical ? 0 : COL.market, y: vertical ? -110 - k * 110 : 20 + k * 110 }, data: { market: m } }))
  for (const { spot, perp, kind } of pairs.filter((p) => p.kind === "auto")) edges.push(hedgeEdge(`auto:${spot.id}`, spot, perp, kind, false, false))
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
  const phone = useMedia("(max-width: 767px)")
  const [provenance, setProvenance] = useState(!phone)
  // The phone layout is vertical and has no source rail. Turning provenance on there brings the wide layout back.
  const vertical = phone && !provenance
  const [links, setLinks] = useState<Link[]>(() => cleanLinks(parseLinks(localStorage.getItem(key)), items))
  const [markets, setMarkets] = useState<MarketSignal[]>(() => links.flatMap((l) => ("market" in l ? [l.market] : [])))
  const [note, setNote] = useState("")
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN_KEY) === "1")
  const [fresh, setFresh] = useState<string[]>([])
  const [unhedged, setUnhedged] = useState<Set<string>>(new Set())
  // The spot being paired (selected, or being dragged), and the rubber band while it is dragged.
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [band, setBand] = useState<{ from: { x: number; y: number }; to: { x: number; y: number }; overId: string | null; invalidId: string | null } | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const press = useRef<{ id: string; x: number; y: number; dragging: boolean } | null>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const threshold = loadPermissions().driftPct
  const base = useMemo(() => layout({ items, list, markets, links, demo, names, vertical, provenance: !vertical && provenance, threshold }), [items, list, markets, links, demo, names, vertical, provenance, threshold])
  const [nodes, setNodes, onNodesChange] = useNodesState(base.nodes)
  useEffect(() => setNodes(base.nodes), [base, setNodes])
  const { fitView } = useReactFlow()
  const padding = vertical ? FIT_PADDING.phone : FIT_PADDING.desktop
  // A different arrangement needs a new fit, once its nodes are in and measured.
  useEffect(() => {
    const t = setTimeout(() => void fitView({ padding }), 120)
    return () => clearTimeout(t)
  }, [vertical, provenance, markets.length, padding, fitView])
  const spotMids = useSpotMids(demo, list)

  // Status messages last 3 s, except the prompt that goes with a selected spot.
  useEffect(() => {
    if (!note || sourceId) return
    const t = setTimeout(() => setNote(""), 3000)
    return () => clearTimeout(t)
  }, [note, sourceId])
  // A new link marches for 3 s, then rests.
  useEffect(() => {
    if (fresh.length === 0) return
    const t = setTimeout(() => setFresh([]), 3000)
    return () => clearTimeout(t)
  }, [fresh])

  const save = (next: Link[]) => {
    setLinks(next)
    localStorage.setItem(key, JSON.stringify(next))
  }
  const byId = (id: string) => items.find((i) => i.id === id)
  const source = sourceId ? (byId(sourceId) ?? null) : null
  const bubbleEl = (id: string) => [...(canvas.current?.querySelectorAll<HTMLElement>("[data-map-id]") ?? [])].find((el) => el.dataset.mapId === id)
  const linked = (spotIds: string[]) => {
    localStorage.setItem(SEEN_KEY, "1")
    setSeen(true)
    setFresh(spotIds)
  }

  // Auto-link: pair every spot holding with a short perp on the same coin, then say what is left unhedged.
  function autoLink() {
    const { pairs, unpaired } = autoPairs(items)
    const added = pairs.filter((p) => !links.some((l) => l.spotId === p.spotId))
    save([...links.filter((l) => !added.some((p) => p.spotId === l.spotId)), ...added])
    if (pairs.length > 0) linked(added.map((p) => p.spotId))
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
      linked([spotId])
      setNote(`Linked ${spot.coin} spot to the ${perp.coin} perp.`)
    } else if (market) {
      save([...links.filter((l) => l.spotId !== spotId), { spotId, market }])
      setPreviewId(null)
      linked([spotId])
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
    invalidId: band?.invalidId ?? null,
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
      setBand({ from: { x: b.left + b.width / 2 - rect.left, y: b.top + b.height / 2 - rect.top }, to: { x: e.clientX - rect.left, y: e.clientY - rect.top }, overId: hit?.valid ? hit.id : null, invalidId: hit && !hit.valid ? hit.id : null })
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
    openPair: setPreviewId,
  }

  const edges: Edge[] = [
    ...base.edges,
    ...links.map((l): Edge => {
      const spot = byId(l.spotId)!
      if ("perpId" in l) return hedgeEdge(`link:${l.spotId}`, spot, byId(l.perpId)!, "link", linkStats(spot, byId(l.perpId)!, threshold).drifted, fresh.includes(l.spotId))
      return { id: `link:${l.spotId}`, type: "hedge", source: l.spotId, target: `m:${l.market.question}`, data: { label: `Hedge · ${l.market.outcome} ${l.market.price.toFixed(2)}`, kind: "market", drifted: false, fresh: fresh.includes(l.spotId), spotId: l.spotId } satisfies ArcData }
    }),
  ]

  function onDrop(e: DragEvent) {
    const signal = parseSignal(e.dataTransfer.getData(SIGNAL_MIME))
    if (!signal) return
    e.preventDefault()
    if (signal.kind === "market") {
      if (!markets.some((m) => m.question === signal.market.question)) setMarkets((m) => [...m, signal.market])
      setNote("Market added: drag a spot position onto it to link a hedge.")
    } else setNote("Only a market can be linked. Drop a Polymarket market.")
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

  const hasPerp = items.some((i) => i.platform === "perps")
  const targets = [...items.filter((i) => i.platform === "perps").map((i) => ({ id: i.id, label: `${i.coin} perp ${i.side}` })), ...markets.map((m) => ({ id: `m:${m.question}`, label: `Polymarket: ${m.question}` }))]
  const helper = hasPerp ? (phone ? "Tap a spot, then a perp, to preview a hedge." : "Drag a spot onto a perp to preview a hedge.") : "Add a perp position to preview hedges."

  return (
    <div
      ref={canvas}
      className="surface-hairline relative h-[calc(100svh-168px)] min-h-[560px] min-w-0 overflow-hidden rounded-xl bg-background"
      style={{ backgroundImage: "radial-gradient(ellipse at 60% 40%, rgba(110,139,255,0.06), transparent 60%)" }}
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
          nodesConnectable={false}
          nodesFocusable={false}
          fitView
          fitViewOptions={{ padding }}
          colorMode="dark"
          minZoom={phone ? 0.6 : 0.5}
          proOptions={{ hideAttribution: true }}
          style={{ "--xy-background-color": "transparent" } as CSSProperties}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="rgba(232,238,246,0.05)" />
        </ReactFlow>
      </PairingCtx.Provider>
      <PairsToolbar
        links={links}
        items={items}
        threshold={threshold}
        targets={targets}
        multiWallet={list.length > 1}
        names={names}
        onAutoLink={autoLink}
        onPreview={setPreviewId}
        onUnlink={(l) => save(links.filter((x) => x !== l))}
        onLink={link}
      />
      <LegendToolbar provenance={provenance} onToggle={() => setProvenance(!provenance)} />
      <ZoomPill />
      <p role="status" className="surface-float absolute bottom-3 left-1/2 z-20 max-w-[calc(100%-6rem)] -translate-x-1/2 rounded-2xl px-4 py-1.5 text-center text-meta text-muted-foreground empty:hidden" data-testid="map-status">
        {note || (seen && hasPerp ? "" : helper)}
      </p>
      {band && (
        <svg className="pointer-events-none absolute inset-0 z-10 size-full" aria-hidden="true">
          <line x1={band.from.x} y1={band.from.y} x2={band.to.x} y2={band.to.y} stroke={band.invalidId ? "var(--color-status-breached)" : "var(--color-accent)"} strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" data-testid="map-rubber-band" />
          <circle cx={band.to.x} cy={band.to.y} r={4} fill={band.invalidId ? "var(--color-status-breached)" : "var(--color-accent)"} />
        </svg>
      )}
      {preview && previewModel && (
        <HedgePreviewPanel
          spot={preview.spot}
          perp={preview.perp}
          preview={previewModel}
          warnings={hedgeWarnings(previewModel, { spot: preview.spot, perp: preview.perp, coveragePct, liqDistancePct: liqDistancePct(liqPx == null ? null : Number(liqPx), preview.market.markPx) })}
          coveragePct={coveragePct}
          threshold={threshold}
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
