import { useEffect, useRef, useState } from "react"

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

// Eases the shown number to a new target over `ms`. The first value, a missing value and reduced motion jump.
export function useTween(target: number, ms?: number): number
export function useTween(target: number | null, ms?: number): number | null
export function useTween(target: number | null, ms = 300): number | null {
  const [shown, setShown] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = from.current
    if (target === null || start === null || start === target || reduced()) {
      from.current = target
      setShown(target)
      return
    }
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms)
      from.current = start + (target - start) * (1 - (1 - k) ** 3)
      setShown(from.current)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return shown
}
