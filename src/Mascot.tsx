import { useEffect, useRef, useState } from "react"
import alert from "@/assets/mascot/alert.svg"
import happy from "@/assets/mascot/happy.svg"
import idle from "@/assets/mascot/idle.svg"
import thinking from "@/assets/mascot/thinking.svg"

export type MascotState = "idle" | "thinking" | "happy" | "alert"

const SRC: Record<MascotState, string> = { idle, thinking, happy, alert }

// The brand-kit mascot (design/brand-kit/mascot). Decorative: the text next to it says the same thing.
export function Mascot({ state, className = "h-12" }: { state: MascotState; className?: string }) {
  return (
    <img
      src={SRC[state]}
      alt=""
      aria-hidden="true"
      draggable={false}
      data-testid="mascot"
      data-state={state}
      className={`w-auto select-none ${state === "thinking" ? "motion-safe:animate-bob" : ""} ${className}`}
    />
  )
}

const MAX_SHIFT = 6
const MAX_TILT = 8
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

// The mascot above the chat: it leans toward the cursor and is happy for a moment when clicked. Its resting state
// follows the agent (idle, thinking, alert). With reduced motion it stays still and only swaps its face.
export function InteractiveMascot({ state, className }: { state: MascotState; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [poked, setPoked] = useState(false)
  useEffect(() => {
    if (reduced()) return
    let frame = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const el = ref.current
        if (!el) return
        const r = el.getBoundingClientRect()
        const dx = (e.clientX - (r.left + r.width / 2)) / window.innerWidth
        const dy = (e.clientY - (r.top + r.height / 2)) / window.innerHeight
        const clamp = (x: number) => Math.max(-1, Math.min(1, x * 2))
        el.style.transform = `translate(${clamp(dx) * MAX_SHIFT}px, ${clamp(dy) * MAX_SHIFT}px) rotate(${clamp(dx) * MAX_TILT}deg)`
      })
    }
    window.addEventListener("pointermove", onMove)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("pointermove", onMove)
    }
  }, [])
  useEffect(() => {
    if (!poked) return
    const t = setTimeout(() => setPoked(false), 1200)
    return () => clearTimeout(t)
  }, [poked])

  return (
    <button
      ref={ref}
      type="button"
      onClick={() => setPoked(true)}
      aria-label="Say hi to Midbook"
      data-testid="mascot-button"
      className={`rounded-2xl outline-none transition-transform duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring`}
    >
      <Mascot state={poked ? "happy" : state} className={`${poked ? "motion-safe:animate-hop" : ""} ${className ?? ""}`} />
    </button>
  )
}
