import { useCallback, useEffect, useState } from "react"
import { fetchFreeze, postFreeze, type FreezeView } from "./freeze"

// null while the first read is in flight: callers treat it as frozen.
export function useFreeze(): { view: FreezeView | null; set: (frozen: boolean) => Promise<void>; busy: boolean } {
  const [view, setView] = useState<FreezeView | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    void fetchFreeze().then((v) => live && setView(v))
    return () => {
      live = false
    }
  }, [])
  const set = useCallback(async (frozen: boolean) => {
    setBusy(true)
    setView(await postFreeze(frozen))
    setBusy(false)
  }, [])
  return { view, set, busy }
}
