import { useSyncExternalStore } from "react"

// Tailwind's lg breakpoint: portfolio details and the toolbar are a wide row from here up and a bottom sheet below.
const WIDE = "(min-width: 1024px)"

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
