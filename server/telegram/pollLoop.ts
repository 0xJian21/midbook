// The getUpdates long-poll loop, with everything it touches injected so it can be tested.
import type { TelegramApi, Update } from "./api.ts"

export type PollLoopDeps = {
  api: Pick<TelegramApi, "getUpdates" | "hasWebhook" | "deleteWebhook">
  handleUpdate: (update: Update) => Promise<void>
  loadOffset: () => number
  saveOffset: (offset: number) => void
  log: (line: string) => void
  sleep: (ms: number) => Promise<void>
  signal?: AbortSignal
  // Checked each iteration; false means another process took the poller lock, so stop.
  stillOwnsLock?: () => boolean
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "unknown error")

// Long polling needs no webhook. Fail-open: a Telegram blip here must not stop the bot.
async function clearWebhook({ api, log }: Pick<PollLoopDeps, "api" | "log">) {
  try {
    const had = await api.hasWebhook()
    await api.deleteWebhook()
    log(had ? "Cleared a webhook" : "No webhook")
  } catch {
    log("deleteWebhook failed")
  }
}

export async function runPollLoop(deps: PollLoopDeps): Promise<void> {
  const { api, handleUpdate, loadOffset, saveOffset, log, sleep, signal, stillOwnsLock } = deps
  await clearWebhook(deps)

  // Only the last fully handled update is confirmed to Telegram. Confirming earlier can skip
  // a batch if we crash mid-handle. We still long-poll while a batch is in flight: same
  // offset, so a slow /status does not stall new messages. That poll can return an update we
  // already took (or finished), so every update_id is deduped: ids in `seen` are never removed.
  let offset = loadOffset()
  const seen = new Set<number>()
  let queued: Update[] = []
  let handling: Promise<void> | null = null
  let backoffMs = 1000

  async function handleBatch(updates: Update[]) {
    for (const update of updates) {
      try {
        await handleUpdate(update)
      } catch {
        log("Update handler failed")
      }
      try {
        saveOffset(update.update_id + 1)
        offset = Math.max(offset, update.update_id + 1)
      } catch {
        log("Offset save failed")
      }
    }
  }

  function startHandle() {
    if (handling || queued.length === 0) return
    const batch = queued
    queued = []
    handling = handleBatch(batch).finally(() => {
      handling = null
      startHandle()
    })
  }

  while (!signal?.aborted) {
    if (stillOwnsLock && !stillOwnsLock()) {
      log("Lost the poller lock, exiting")
      break
    }
    let updates: Update[]
    try {
      updates = await api.getUpdates(offset, 25)
    } catch (e) {
      log(`getUpdates failed: ${errorMessage(e)}. Retrying in ${backoffMs / 1000}s`)
      await sleep(backoffMs)
      backoffMs = Math.min(backoffMs * 2, 60_000)
      continue
    }
    backoffMs = 1000
    const fresh = updates.filter((u) => u.update_id + 1 > offset && !seen.has(u.update_id))
    if (fresh.length === 0) continue
    for (const u of fresh) seen.add(u.update_id)
    if (!handling) {
      queued.push(...fresh)
      startHandle()
    } else if (queued.length === 0) {
      queued.push(...fresh)
    } else {
      // One batch running and one waiting: await to bound the queue, then enqueue.
      queued.push(...fresh)
      await handling
    }
  }
  // Drain the current batch and anything already queued behind it.
  startHandle()
  while (handling) await handling
}
