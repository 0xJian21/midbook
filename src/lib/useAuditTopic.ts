import { useEffect, useState } from "react"
import { auditTopic } from "./audit/receipt"

export function useAuditTopic() {
  const [topic, setTopic] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    void auditTopic().then((t) => live && setTopic(t))
    return () => {
      live = false
    }
  }, [])
  return topic
}
