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
  const { api, handleUpdate, loadOffset, saveOffset, log, sleep, signal } = deps
  await clearWebhook(deps)

  // Next offset to ask for. Moves as soon as updates are accepted; the file moves after each is handled.
  let offset = loadOffset()
  // At most one batch is handled at a time, and at most one more waits behind it.
  let inFlight: Promise<void> = Promise.resolve()
  let backoffMs = 1000

  async function handleBatch(updates: Update[]) {
    for (const update of updates) {
      try {
        await handleUpdate(update)
      } catch {
        log("Update handler failed")
      }
      // Persisted even after a handler failure, so a poison update is not replayed on every restart.
      try {
        saveOffset(update.update_id + 1)
      } catch {
        log("Offset save failed")
      }
    }
  }

  while (!signal?.aborted) {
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
    if (updates.length === 0) continue
    // A slow /status holds only its own batch. Waiting here (not before the poll) bounds the queue.
    await inFlight
    offset = Math.max(offset, ...updates.map((u) => u.update_id + 1))
    inFlight = handleBatch(updates)
  }
  await inFlight
}
