import { createAuditService, type AuditService } from "./service.ts"

// For tests: a local audit service plus the JSON text of every event it newly recorded, in order.
export function recordingAudit(now: () => Date, maxPosts?: number): { audit: AuditService; recorded: string[] } {
  const inner = createAuditService({ now, maxPosts })
  const recorded: string[] = []
  const audit: AuditService = {
    ...inner,
    async post(event) {
      const r = await inner.post(event)
      if (r.ok && !r.duplicate) recorded.push(JSON.stringify(r.event))
      return r
    },
  }
  return { audit, recorded }
}
