import { useEffect, useRef, useState, type ReactNode } from "react"
import { useReactFlow, useStore } from "@xyflow/react"
import { ChevronDown, Maximize2, Minus, MoreHorizontal, Plus, Sparkles, Trash2, TriangleAlert } from "lucide-react"
import { formatUsd } from "@/lib/hedge"
import { linkStats, type Item, type Link } from "@/lib/portfolioModel"

const iconButton = "grid size-8 place-items-center rounded-full text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent"
const pillButton = "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-meta font-medium outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent"

// A small popover under its trigger: closes on Escape or a press outside.
function Popover({ trigger, label, children }: { trigger: ReactNode; label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("pointerdown", away)
      document.removeEventListener("keydown", esc)
    }
  }, [open])
  return (
    <div ref={root} className="relative">
      <button type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)} className={pillButton}>
        {trigger}
      </button>
      {open && (
        <div role="dialog" aria-label={label} className="surface-drawer absolute top-full left-0 z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] space-y-2 rounded-xl p-3">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

type PairsProps = {
  links: Link[]
  items: Item[]
  threshold: number
  targets: { id: string; label: string }[]
  multiWallet: boolean
  names: Record<string, string>
  onAutoLink: () => void
  onPreview: (spotId: string) => void
  onUnlink: (link: Link) => void
  onLink: (spotId: string, target: string) => void
}

// Top-left: Auto-link, the pairs list, and the two selects that pair without a pointer.
export function PairsToolbar({ links, items, threshold, targets, multiWallet, names, onAutoLink, onPreview, onUnlink, onLink }: PairsProps) {
  const byId = (id: string) => items.find((i) => i.id === id)!
  const spots = items.filter((i) => i.platform === "spot")
  const [pick, setPick] = useState({ spot: "", target: "" })
  const select = "h-8 w-full rounded-md border border-input bg-background px-2 text-meta"
  return (
    <div className="surface-float absolute top-3 left-3 z-20 flex h-10 items-center gap-0.5 rounded-full px-1" data-testid="map-toolbar">
      <button type="button" onClick={onAutoLink} aria-label="Auto-link" className={`${pillButton} text-foreground`} data-testid="auto-link">
        <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
        <span className="max-sm:sr-only">Auto-link</span>
      </button>
      <Popover
        label={`Pairs, ${links.length}`}
        trigger={
          <>
            Pairs · <span className="font-figure">{links.length}</span>
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </>
        }
      >
        {(close) => (
          <>
            {links.length === 0 && <p className="text-meta text-muted-foreground">None yet. Auto-link pairs offsetting positions, or drag a spot bubble onto a perp.</p>}
            <ul className="space-y-1.5">
              {links.map((l) => {
                const spot = byId(l.spotId)
                const s = "perpId" in l ? linkStats(spot, byId(l.perpId), threshold) : null
                return (
                  <li key={l.spotId} className="flex items-center gap-2 rounded-lg bg-raised/60 px-2.5 py-2 text-meta" data-testid="map-link">
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{spot.coin} spot</span> ↔ {"perpId" in l ? `${byId(l.perpId).coin} perp` : `“${l.market.question}”`}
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
                      <button
                        type="button"
                        onClick={() => {
                          onPreview(l.spotId)
                          close()
                        }}
                        aria-label={`Preview ${spot.coin} hedge`}
                        className="rounded-md px-2 py-1 text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent"
                        data-testid="map-link-preview"
                      >
                        Preview
                      </button>
                    )}
                    <button type="button" aria-label={`Unlink ${spot.coin}`} onClick={() => onUnlink(l)} className={`${iconButton} size-7`}>
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Popover>
      <Popover
        label="Add pair"
        trigger={
          <>
            <span className="sm:hidden">
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </span>
            <span className="max-sm:hidden">+ Pair</span>
          </>
        }
      >
        {(close) => (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!pick.spot || !pick.target) return
              onLink(pick.spot, pick.target)
              close()
            }}
          >
            <p className="label-caps">Pair without dragging</p>
            <select aria-label="Spot position" value={pick.spot} onChange={(e) => setPick((p) => ({ ...p, spot: e.target.value }))} className={select} data-testid="link-spot">
              <option value="">Spot…</option>
              {spots.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.coin} spot{multiWallet ? ` (${names[i.address.toLowerCase()] ?? "wallet"})` : ""}
                </option>
              ))}
            </select>
            <select aria-label="Hedge with" value={pick.target} onChange={(e) => setPick((p) => ({ ...p, target: e.target.value }))} className={select} data-testid="link-target">
              <option value="">Hedge with…</option>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <button type="submit" className="h-8 w-full rounded-md border border-input text-meta font-medium outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent" data-testid="link-submit">
              Link
            </button>
          </form>
        )}
      </Popover>
    </div>
  )
}

// Top-right: what the ring styles mean, and the provenance rail toggle.
export function LegendToolbar({ provenance, onToggle }: { provenance: boolean; onToggle: () => void }) {
  return (
    <div className="surface-float absolute top-3 right-3 z-20 flex h-10 items-center gap-1 rounded-full px-2 text-meta text-muted-foreground" data-testid="map-legend">
      <span className="hidden items-center gap-3 px-2 md:flex">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-full border-[3px] border-long" /> Long
        </span>
        <span className="flex items-center gap-1.5">
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
            <circle cx="6" cy="6" r="4.5" fill="none" strokeWidth="3" strokeDasharray="4 3" className="stroke-short" />
          </svg>
          Short
        </span>
        <span className="flex items-center gap-1.5">
          <TriangleAlert className="size-3 text-status-drifting" aria-hidden="true" /> Drifting
        </span>
      </span>
      <button type="button" aria-pressed={!provenance} onClick={onToggle} className={`${pillButton} text-muted-foreground`} data-testid="map-provenance-toggle">
        {provenance ? "Hide provenance" : "Show provenance"}
      </button>
    </div>
  )
}

// Bottom-right (desktop): zoom out, the zoom level, zoom in and fit.
export function ZoomPill() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const zoom = useStore((s) => s.transform[2])
  return (
    <div className="surface-float absolute right-3 bottom-3 z-20 hidden h-10 items-center gap-0.5 rounded-full px-1 md:flex" data-testid="map-zoom">
      <button type="button" aria-label="Zoom out" onClick={() => void zoomOut()} className={iconButton}>
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <span className="w-12 text-center font-figure text-meta tabular-nums" data-testid="map-zoom-level">
        {Math.round(zoom * 100)}%
      </span>
      <button type="button" aria-label="Zoom in" onClick={() => void zoomIn()} className={iconButton}>
        <Plus className="size-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label="Fit view" onClick={() => void fitView({ padding: 0.12 })} className={iconButton}>
        <Maximize2 className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
