import { useEffect, useState } from "react"
import { fetchAgentEns, type AgentEns } from "./ens"

// undefined while asking. Kept for the visit, so a later mount shows the chip at once.
let known: AgentEns | null | undefined
export function useAgentEns() {
  const [a, setA] = useState<AgentEns | null | undefined>(known)
  useEffect(() => {
    if (known !== undefined) return
    let live = true
    void fetchAgentEns().then((x) => {
      known = x
      if (live) setA(x)
    })
    return () => {
      live = false
    }
  }, [])
  return a
}
