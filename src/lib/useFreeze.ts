import { useCallback, useEffect, useState } from "react"
import { fetchFreeze, postFreeze, type FreezeRefusal, type FreezeView } from "./freeze"

// null while the first read is in flight: callers treat it as frozen.
export function useFreeze(): {
  view: FreezeView | null
  set: (frozen: boolean, adminToken?: string) => Promise<void>
  busy: boolean
  refusal: FreezeRefusal | null
} {
  const [view, setView] = useState<FreezeView | null>(null)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<FreezeRefusal | null>(null)
  useEffect(() => {
    let live = true
    void fetchFreeze().then((v) => live && setView(v))
    return () => {
      live = false
    }
  }, [])
  const set = useCallback(async (frozen: boolean, adminToken?: string) => {
    setBusy(true)
    const r = await postFreeze(frozen, adminToken)
    setRefusal(r.refusal)
    // A refused unfreeze leaves the server frozen, so the card keeps what it showed.
    if (!r.refusal) setView(r.view)
    setBusy(false)
  }, [])
  return { view, set, busy, refusal }
}
