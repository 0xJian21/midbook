import { Info } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  formatPrice,
  formatUsd,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  type HedgeGroup,
} from "@/lib/hedge"

const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 })

const LIQ_ABSURD_NOTE =
  "Liq. distance above 1,000% usually means a portfolio-margin account, where the liquidation price is computed for the whole account, not this one leg."

const dash = "—"
const signed = (v: number) => (v > 0 ? "+" : "")
// Rounds first so a tiny negative never shows as "-0.00%".
const pct = (v: number, digits = 2) => {
  const r = Number(v.toFixed(digits))
  return `${signed(r)}${r.toFixed(digits)}%`
}
const orDash = <T,>(v: number | null, f: (v: number) => T) => (v === null ? dash : f(v))

export function HedgeGroups({ groups }: { groups: HedgeGroup[] }) {
  const hedged = groups.filter((g) => g.hedged)
  const ungrouped = groups.filter((g) => !g.hedged)
  if (groups.length === 0) return null
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Hedge groups</h2>
      {hedged.length === 0 ? (
        <p className="text-muted-foreground">No spot + perp short pairs.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Underlying</TableHead>
              <TableHead className="text-right">Spot</TableHead>
              <TableHead className="text-right">Perp short</TableHead>
              <TableHead className="text-right">Drift</TableHead>
              <TableHead className="text-right">Funding / h</TableHead>
              <TableHead className="text-right">Funding / year</TableHead>
              <TableHead className="text-right">Funding received</TableHead>
              <TableHead className="text-right">Mark</TableHead>
              <TableHead className="text-right">Liq. price</TableHead>
              <TableHead className="text-right">Liq. distance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {hedged.map((g) => (
              <GroupRow key={g.underlying} g={g} />
            ))}
          </TableBody>
        </Table>
      )}
      {hedged.some((g) => isLiqDistanceAbsurd(g.liqDistance)) && (
        <p className="text-sm text-muted-foreground" data-testid="liq-footnote">
          {LIQ_ABSURD_NOTE}
        </p>
      )}

      {ungrouped.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-medium">Ungrouped legs</h3>
          <p className="text-sm text-muted-foreground">
            No matching perp short / spot leg, so no drift is computed.
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Underlying</TableHead>
                <TableHead>Leg</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead className="text-right">Notional</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ungrouped.map((g) => (
                <UngroupedRows key={g.underlying} g={g} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  )
}

function GroupRow({ g }: { g: HedgeGroup }) {
  const u = g.underlying
  const alert = isDriftAlert(g.drift)
  const liqAlert = isLiqAlert(g.liqDistance)
  const liqPx = g.perp?.liquidationPx ?? null
  return (
    <TableRow data-testid={`group-${u}`}>
      <TableCell>{u}</TableCell>
      <TableCell className="text-right">
        {num.format(Number(g.spot?.total))}
        <div className="text-muted-foreground">{orDash(g.spotNotional, formatUsd)}</div>
      </TableCell>
      <TableCell className="text-right">
        {num.format(Math.abs(Number(g.perp?.szi)))}
        <div className="text-muted-foreground">{formatUsd(g.perpShortNotional)}</div>
      </TableCell>
      <TableCell className="text-right">
        <span data-testid={`drift-${u}`}>{orDash(g.drift, (d) => pct(d))}</span>{" "}
        {alert ? (
          <Badge variant="destructive" data-testid={`drift-badge-${u}`}>
            Drifted
          </Badge>
        ) : (
          g.drift !== null && <Badge variant="outline">Hedged</Badge>
        )}
      </TableCell>
      <TableCell className="text-right" data-testid={`funding-hourly-${u}`}>
        {orDash(g.fundingHourlyPct, (f) => pct(f, 5))}
      </TableCell>
      <TableCell className="text-right" data-testid={`funding-annual-${u}`}>
        {orDash(g.fundingAnnualPct, (f) => pct(f))}
      </TableCell>
      <TableCell
        className={`text-right ${g.fundingReceivedUsd !== null && g.fundingReceivedUsd < 0 ? "text-destructive" : "text-green-600"}`}
        data-testid={`funding-cum-${u}`}
      >
        {orDash(g.fundingReceivedUsd, (f) => signed(f) + formatUsd(f))}
      </TableCell>
      <TableCell className="text-right">{orDash(g.mark, formatPrice)}</TableCell>
      <TableCell className="text-right">
        {liqPx === null ? dash : formatPrice(Number(liqPx))}
      </TableCell>
      <TableCell className="text-right">
        <span data-testid={`liq-distance-${u}`}>{orDash(g.liqDistance, (d) => pct(d))}</span>{" "}
        {isLiqDistanceAbsurd(g.liqDistance) && (
          <span title={LIQ_ABSURD_NOTE} data-testid={`liq-note-${u}`}>
            <Info aria-label="Liq. distance note" className="inline size-4" />
          </span>
        )}
        {liqAlert && (
          <Badge variant="destructive" data-testid={`liq-badge-${u}`}>
            Near liquidation
          </Badge>
        )}
      </TableCell>
    </TableRow>
  )
}

function UngroupedRows({ g }: { g: HedgeGroup }) {
  const u = g.underlying
  const perpSide = g.perp && Number(g.perp.szi) < 0 ? "Perp short" : "Perp long"
  return (
    <>
      {g.spot && (
        <TableRow data-testid={`ungrouped-${u}`}>
          <TableCell>{u}</TableCell>
          <TableCell>Spot</TableCell>
          <TableCell className="text-right">{num.format(Number(g.spot.total))}</TableCell>
          <TableCell className="text-right">{orDash(g.spotNotional, formatUsd)}</TableCell>
        </TableRow>
      )}
      {g.perp && (
        <TableRow data-testid={`ungrouped-${u}`}>
          <TableCell>{u}</TableCell>
          <TableCell>{perpSide}</TableCell>
          <TableCell className="text-right">{num.format(Math.abs(Number(g.perp.szi)))}</TableCell>
          <TableCell className="text-right">
            {formatUsd(Math.abs(Number(g.perp.positionValue)))}
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
