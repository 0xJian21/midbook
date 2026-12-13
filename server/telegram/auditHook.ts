// Telegram decisions go to the same local audit service as /api/audit (AuditService.post).
// Nothing here signs or executes: it records what the owner decided. Logs carry fixed phrases, the
// kind and a fixed error code only: never the event body, a key or a URL.
import type { OnDraftEvent } from "../../src/lib/draft.ts"
import { toDraftAuditEvent } from "../../src/lib/audit/draftEvents.ts"
import { createAuditService, type AuditService } from "../audit/service.ts"

// The decision is already recorded when this runs, so a failed post is logged and never thrown.
// Returns the post promise so a test can await it; the bot ignores it.
export function createAuditHook(service: AuditService, scope: "demo" | "live", log: (line: string) => void): OnDraftEvent {
  return async (e) => {
    try {
      const event = toDraftAuditEvent(e, scope)
      try {
        const r = await service.post(event)
        log(r.ok ? `Audit posted kind=${event.kind}` : `Audit post failed kind=${event.kind} error=${r.error}`)
      } catch {
        log(`Audit post failed kind=${event.kind} error=post_threw`)
      }
    } catch {
      log("Audit post failed error=post_threw")
    }
  }
}

// The bot keeps its own local trail in memory: it is a separate process from the web server, so these
// records are not shown in the console.
export function makeTelegramAuditOnEvent(log: (line: string) => void): { onEvent: OnDraftEvent; onDemoEvent: OnDraftEvent } {
  const service = createAuditService({ now: () => new Date() })
  return { onEvent: createAuditHook(service, "live", log), onDemoEvent: createAuditHook(service, "demo", log) }
}
