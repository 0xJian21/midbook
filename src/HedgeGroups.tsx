import { useRef, useState } from "react"
import { Info } from "lucide-react"
import { ExplainPanel, type ExplainState } from "@/ExplainPanel"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { DataSource } from "@/lib/demo"
import { buildExplainInput, templateExplanation, type ExplainInput, type Explanation } from "@/lib/explain"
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

async function requestExplanation(
  input: ExplainInput,
  signal: AbortSignal,
): Promise<Explanation & { model?: string }> {
  const res = await fetch("/api/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input }),
    signal,
  })
  if (!res.ok) throw new Error(`Explain service returned HTTP ${res.status}`)
  return res.json()
}

type Account = Parameters<typeof buildExplainInput>[1]

export function HedgeGroups({
  groups,
  account,
  source,
}: {
  groups: HedgeGroup[]
  account: Account
  source: DataSource
}) {
  const [explain, setExplain] = useState<ExplainState | null>(null)
  const controller = useRef<AbortController | null>(null)

  function explainGroup(g: HedgeGroup) {
    controller.current?.abort()
    const c = (controller.current = new AbortController())
    const input = buildExplainInput(g, account)
    setExplain({ underlying: g.underlying, status: "loading" })
    requestExplanation(input, c.signal).then(
      ({ model, ...explanation }) =>
        setExplain({ underlying: g.underlying, status: "done", explanation, model, unreachable: false }),
      () => {
        if (c.signal.aborted) return
        setExplain({
          underlying: g.underlying,
          status: "done",
          explanation: templateExplanation(input),
          unreachable: true,
        })
      },
    )
  }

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
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {hedged.map((g) => (
              <GroupRow
                key={g.underlying}
                g={g}
                busy={explain?.status === "loading" && explain.underlying === g.underlying}
                onExplain={() => explainGroup(g)}
              />
            ))}
          </TableBody>
        </Table>
      )}
      {hedged.some((g) => isLiqDistanceAbsurd(g.liqDistance)) && (
        <p className="text-sm text-muted-foreground" data-testid="liq-footnote">
          {LIQ_ABSURD_NOTE}
        </p>
      )}
      {explain && <ExplainPanel state={explain} source={source} />}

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

function GroupRow({ g, busy, onExplain }: { g: HedgeGroup; busy: boolean; onExplain: () => void }) {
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
        {g.drift !== null && Number(g.drift.toFixed(2)) !== 0 && (
          <div className="text-xs text-muted-foreground" data-testid={`drift-direction-${u}`}>
            {g.drift > 0 ? "under-hedged" : "over-hedged"}
          </div>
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
      <TableCell>
        <Button variant="outline" size="sm" disabled={busy} onClick={onExplain} data-testid={`explain-${u}`}>
          {busy ? "Explaining…" : "Explain"}
        </Button>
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
