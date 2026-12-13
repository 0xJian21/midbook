import { useEffect, useRef, useState } from "react"

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

// A number that eases to its target over `ms`. Jumps straight there under prefers-reduced-motion.
export function useTween(target: number, ms = 300): number {
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const duration = reduced() ? 0 : ms
    const start = performance.now()
    const origin = from.current
    let frame = 0
    const tick = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration)
      const v = origin + (target - origin) * (1 - (1 - t) ** 3)
      from.current = v
      setValue(v)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, ms])
  return value
}
