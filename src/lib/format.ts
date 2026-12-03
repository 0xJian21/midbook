import { formatUsd } from "./hedge.ts"

// The one place numbers become display strings. The console and the explain path both use it,
// so the UI and the model/template can never show different digits for the same value.

export const dash = "—"

export const signed = (v: number) => (v > 0 ? "+" : "")

// Rounds first so a tiny negative never shows as "-0.00%".
export const pct = (v: number, digits = 2) => {
  const r = Number(v.toFixed(digits))
  return `${signed(r)}${r.toFixed(digits)}%`
}

// A share of something (margin used / account value) is never signed.
export const unsignedPct = (v: number, digits = 2) => pct(v, digits).replace(/^\+/, "")

export const signedUsd = (v: number) => signed(v) + formatUsd(v)

const sizeFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 })
export const size = (v: number) => sizeFmt.format(v)
