// Telegram decisions go to the same server-side HCS audit append as /api/audit (AuditService.post).
// Nothing here signs or executes: it records what the owner decided. Logs carry fixed phrases, the
// kind and a fixed error code only: never the event body, a key or a URL.
import type { OnDraftEvent } from "../../src/lib/draft.ts"
import { isRecordableDraftEvent, toDraftAuditEvent } from "../../src/lib/audit/draftEvents.ts"
import type { HcsClient } from "../../src/lib/audit/client.ts"
import { readConfigTopicId, resolveTopicId } from "../hcs/config.ts"
import { createSdkClient } from "../hcs/sdk-client.ts"
import { createAuditService, type AuditService } from "../hcs/service.ts"

type Env = Record<string, string | undefined>

// The decision is already recorded when this runs, so a failed post is logged and never thrown.
// Returns the post promise so a test can await it; the bot ignores it.
export function createAuditHook(service: AuditService, scope: "demo" | "live", log: (line: string) => void): OnDraftEvent {
  return async (e) => {
    try {
      const event = toDraftAuditEvent(e, scope)
      // Same rule the server enforces: a dismissed denied intent is not a decision record.
      if (!isRecordableDraftEvent(event, Date.now())) return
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

// Built the same way as the Vite audit plugin. Missing or malformed topic config: log once and keep
// running, every post then answers not_configured.
export function makeTelegramAuditOnEvent(
  env: Env,
  log: (line: string) => void,
  deps: { client?: HcsClient; configTopicId?: () => string | null } = {},
): { onEvent: OnDraftEvent; onDemoEvent: OnDraftEvent } {
  let topicId: string | null = null
  try {
    topicId = resolveTopicId(env, (deps.configTopicId ?? readConfigTopicId)())
  } catch {
    // Missing or garbled hcs.config.json, or a malformed topic id: the bot must still start.
    topicId = null
  }
  if (topicId === null) log("Audit not configured")
  const service = createAuditService({
    client: deps.client ?? createSdkClient(env),
    fetch,
    getTopicId: () => topicId,
    now: () => new Date(),
  })
  return { onEvent: createAuditHook(service, "live", log), onDemoEvent: createAuditHook(service, "demo", log) }
}
