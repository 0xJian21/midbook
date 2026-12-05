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
