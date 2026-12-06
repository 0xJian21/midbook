import type { Draft } from "./draft"
import type { HedgeGroup } from "./hedge"

// The intent in plain dollars: what you hold, what a drop costs it, what the perp short pays after this order,
// and the net. Mark price only; funding and fees are left out.
export type HedgeImpact = { holdCoins: number; holdUsd: number; dropPct: number; spotLoss: number; shortPays: number; net: number }

export function hedgeImpact(group: HedgeGroup, draft: Draft, dropPct = 10): HedgeImpact | null {
  const hold = Number(group.spot?.total)
  const mark = group.mark
  if (!Number.isFinite(hold) || hold <= 0 || mark === null || mark <= 0) return null
  const before = group.perp ? Math.abs(Number(group.perp.szi)) : 0
  const after = draft.side === "sell" ? before + draft.size : Math.max(0, before - draft.size)
  const move = (mark * dropPct) / 100
  const spotLoss = hold * move
  const shortPays = after * move
  return { holdCoins: hold, holdUsd: hold * mark, dropPct, spotLoss, shortPays, net: shortPays - spotLoss }
}
