// A tiny line of recent prices. Colour only says up or down over the window.
export function Sparkline({ values, className = "h-6 w-16" }: { values: number[]; className?: string }) {
  if (values.length < 2) return <span className={className} aria-hidden="true" />
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const d = values.map((v, i) => `${i === 0 ? "M" : "L"}${((i / (values.length - 1)) * 100).toFixed(2)},${(28 - ((v - lo) / span) * 26).toFixed(2)}`).join(" ")
  const up = values.at(-1)! >= values[0]
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d={d} fill="none" stroke={up ? "var(--color-status-healthy)" : "var(--color-status-breached)"} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
