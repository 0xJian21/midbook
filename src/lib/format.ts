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

// Snapshot convention: a real minus sign (−), a plus for gains, and no sign on a value that rounds to zero.
// Existing places keep the ASCII '-' of signedUsd/pct above.
const minus = (s: string) => s.replace(/^-/, "−")
const cents = (v: number) => Math.round(v * 100) / 100

export const snapUsd = (v: number) => {
  const r = cents(v)
  return r === 0 ? formatUsd(0) : `${r > 0 ? "+" : "−"}${formatUsd(Math.abs(r))}`
}
export const snapPct = (v: number, digits = 2) => {
  const r = Number(v.toFixed(digits))
  return r === 0 ? `${(0).toFixed(digits)}%` : minus(pct(r, digits))
}

// A dollar figure that may be missing: a dash, never $0.
export const money = (v: number | null) => (v === null ? dash : formatUsd(v))
export const signedMoney = (v: number | null) => (v === null ? dash : signedUsd(v))
// Short form for sub-lines in narrow tiles: $1.5K, $12.3M.
const compactFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 })
export const compactMoney = (v: number | null) => (v === null ? dash : compactFmt.format(v))
// Hero figures: whole dollars from $1,000 up, so a number stays short enough to never wrap.
const wholeUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
export const heroUsd = (v: number) => (Math.abs(v) >= 1_000 ? wholeUsd.format(v) : formatUsd(v))
export const heroSignedUsd = (v: number) => signed(v) + heroUsd(v)

export const UNAVAILABLE_TIP = "Hyperliquid's public data doesn't include this."

// 0x + first 4 hex + … + last 4 hex. The full address stays in title / aria-labels.
export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`
