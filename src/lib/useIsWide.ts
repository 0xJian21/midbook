import { useSyncExternalStore } from "react"

// Tailwind's md breakpoint: portfolio details are an inline row from here up and a bottom sheet below.
const WIDE = "(min-width: 768px)"

export function useIsWide() {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(WIDE)
      m.addEventListener("change", notify)
      return () => m.removeEventListener("change", notify)
    },
    () => window.matchMedia(WIDE).matches,
  )
}
