import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Search, SlidersHorizontal, X } from "lucide-react"
import { Popover } from "@/Popover"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { useIsWide } from "@/lib/useIsWide"
import type { RowFilters, SortKey, Venue } from "@/lib/portfolioRows"

export type Segment = "groups" | "legs" | "predictions"
const SEGMENTS: { id: Segment; long: string; short: string }[] = [
  { id: "groups", long: "Hedge groups", short: "Groups" },
  { id: "legs", long: "All legs", short: "Legs" },
  { id: "predictions", long: "Predictions", short: "Predictions" },
]
const SORTS: { id: SortKey; label: string }[] = [
  { id: "notional", label: "Notional" },
  { id: "pnl", label: "PnL" },
  { id: "funding", label: "Funding APR" },
  { id: "delta", label: "Delta" },
]

const chip = (on: boolean) =>
  `rounded-md px-2.5 py-1 text-meta outline-none focus-visible:ring-2 focus-visible:ring-accent ${on ? "bg-surface-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`

function Segmented({ segment, onSegment }: { segment: Segment; onSegment: (s: Segment) => void }) {
  const at = SEGMENTS.findIndex((s) => s.id === segment)
  return (
    <div className="relative grid grid-cols-3 rounded-lg bg-background p-0.5" role="group" aria-label="View">
      <span
        aria-hidden="true"
        className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-raised transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(${at * 100}%)` }}
      />
      {SEGMENTS.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-pressed={segment === s.id}
          onClick={() => onSegment(s.id)}
          className={`relative h-7 rounded-md px-3 text-body whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-accent max-sm:px-2 max-sm:text-meta ${segment === s.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          data-testid={`positions-segment-${s.id}`}
        >
          <span className="max-sm:hidden">{s.long}</span>
          <span className="sm:hidden">{s.short}</span>
        </button>
      ))}
    </div>
  )
}

function VenueChips({ venues, filters, onFilters }: { venues: Venue[]; filters: RowFilters; onFilters: (p: Partial<RowFilters>) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label="Venue">
      <button type="button" aria-pressed={filters.venues.length === 0} onClick={() => onFilters({ venues: [] })} className={chip(filters.venues.length === 0)} data-testid="pf-venue-All">
        All
      </button>
      {venues.map((v) => {
        const on = filters.venues.includes(v)
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onFilters({ venues: on ? filters.venues.filter((x) => x !== v) : [...filters.venues, v] })}
            className={chip(on)}
            data-testid={`pf-venue-${v}`}
          >
            {v}
          </button>
        )
      })}
    </div>
  )
}

function SortControls({ sort, onSort, filters, onFilters, hiddenSmall }: { sort: SortKey; onSort: (s: SortKey) => void; filters: RowFilters; onFilters: (p: Partial<RowFilters>) => void; hiddenSmall: number }) {
  return (
    <div className="space-y-3 text-body">
      <label className="flex items-center justify-between gap-2 text-muted-foreground">
        Sort by
        <select
          value={sort}
          onChange={(e) => onSort(e.target.value as SortKey)}
          className="h-8 rounded-lg border border-input bg-background px-2 text-body text-foreground outline-none focus-visible:border-ring"
          data-testid="pf-sort"
        >
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-muted-foreground">
        <Checkbox checked={!filters.showSmall} onCheckedChange={(c) => onFilters({ showSmall: c !== true })} data-testid="pf-hide-small" />
        Hide small balances{!filters.showSmall && hiddenSmall > 0 && ` (${hiddenSmall} hidden)`}
      </label>
    </div>
  )
}

type Props = {
  segment: Segment
  onSegment: (s: Segment) => void
  filters: RowFilters
  onFilters: (p: Partial<RowFilters>) => void
  sort: SortKey
  onSort: (s: SortKey) => void
  venues: Venue[]
  hiddenSmall: number
  // Present only while a filter is active.
  count: { shown: number; total: number } | null
  onReset: () => void
}

// One row at 1440: segmented view, search, Venue and Sort popovers. At 390 the search and the filters fold into icons.
export function PositionsToolbar({ segment, onSegment, filters, onFilters, sort, onSort, venues, hiddenSmall, count, onReset }: Props) {
  const wide = useIsWide()
  const [searching, setSearching] = useState(false)
  const [sheet, setSheet] = useState(false)
  const search = (
    <Input
      aria-label="Search asset"
      placeholder="Search asset"
      value={filters.query}
      onChange={(e) => onFilters({ query: e.target.value })}
      onKeyDown={(e) => e.key === "Escape" && onFilters({ query: "" })}
      className="h-8 w-full sm:w-56"
      data-testid="pf-search"
      autoFocus={!wide}
    />
  )
  return (
    <div className="sticky top-14 z-20 -mx-4 space-y-2 bg-background/90 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none" data-testid="pf-filters">
      <div className="flex items-center gap-2">
        <Segmented segment={segment} onSegment={onSegment} />
        {wide ? (
          <>
            <div className="ml-auto">{search}</div>
            <Popover label="Venue" testId="pf-venue-trigger">
              <VenueChips venues={venues} filters={filters} onFilters={onFilters} />
            </Popover>
            <Popover label="Sort" testId="pf-sort-trigger">
              <SortControls sort={sort} onSort={onSort} filters={filters} onFilters={onFilters} hiddenSmall={hiddenSmall} />
            </Popover>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label="Search"
              aria-expanded={searching}
              onClick={() => setSearching((s) => !s)}
              className="ml-auto grid size-9 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent"
              data-testid="positions-search-open"
            >
              <Search className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Filters"
              onClick={() => setSheet(true)}
              className="grid size-9 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent"
              data-testid="positions-filter-open"
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {!wide && searching && search}
      {count && (
        <p className="text-meta text-muted-foreground" data-testid="pf-count" aria-live="polite">
          Showing {count.shown} of {count.total} ·{" "}
          <button type="button" onClick={onReset} className="text-accent underline-offset-2 hover:underline" data-testid="pf-reset">
            Clear
          </button>
        </p>
      )}
      {!wide && sheet && (
        <FilterSheet onClose={() => setSheet(false)}>
          <div className="space-y-1">
            <p className="caps-label">Venue</p>
            <VenueChips venues={venues} filters={filters} onFilters={onFilters} />
          </div>
          <SortControls sort={sort} onSort={onSort} filters={filters} onFilters={onFilters} hiddenSmall={hiddenSmall} />
        </FilterSheet>
      )}
    </div>
  )
}

function FilterSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), [])
  // Portalled: the sticky toolbar's backdrop blur would otherwise be the containing block of this fixed layer.
  return createPortal(
    <div className="dark fixed inset-0 z-50 font-brand text-foreground" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <button type="button" tabIndex={-1} aria-label="Close filters" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Filters" className="card absolute inset-x-0 bottom-0 space-y-4 rounded-b-none bg-raised p-4" data-testid="positions-filter-sheet">
        <span className="mx-auto -mt-1 block h-1 w-10 rounded-full bg-muted-foreground/40" aria-hidden="true" data-testid="sheet-handle" />
        <div className="flex items-center justify-between">
          <h2 className="text-title font-semibold">Filters</h2>
          <button type="button" aria-label="Close" data-autofocus onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-accent focus-visible:ring-2 focus-visible:ring-accent">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
