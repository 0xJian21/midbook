import { describe, expect, it } from "vitest"
import type { Update } from "./api"
import { createTelegramApi } from "./api"
import { createFakeTelegram } from "./fakeTelegram"
import { runPollLoop, type PollLoopDeps } from "./pollLoop"

const TOKEN = "123456:TEST-token-not-real"
const upd = (id: number): Update => ({ update_id: id, message: { chat: { id: 1, type: "private" }, text: "hi" } })
const tick = () => new Promise((r) => setTimeout(r, 0))

// A scripted getUpdates: each call takes the next step, then the loop is aborted.
function setup(steps: (Update[] | Error)[], over: Partial<PollLoopDeps> = {}) {
  const abort = new AbortController()
  const logs: string[] = []
  const offsets: number[] = []
  const saved: number[] = []
  const sleeps: number[] = []
  const handled: number[] = []
  let calls = 0
  const deps: PollLoopDeps = {
    api: {
      getUpdates: async (offset) => {
        offsets.push(offset)
        const step = steps[calls++]
        if (calls >= steps.length) abort.abort()
        if (step instanceof Error) throw step
        return step ?? []
      },
      hasWebhook: async () => false,
      deleteWebhook: async () => {},
    },
    handleUpdate: async (u) => void handled.push(u.update_id),
    loadOffset: () => 0,
    saveOffset: (n) => void saved.push(n),
    log: (l) => logs.push(l),
    sleep: async (ms) => void sleeps.push(ms),
    signal: abort.signal,
    ...over,
  }
  return { deps, logs, offsets, saved, sleeps, handled }
}

describe("runPollLoop", () => {
  it("starts from the persisted offset, advances it, and persists after each handled update", async () => {
    const s = setup([[upd(10), upd(11)], []], { loadOffset: () => 10 })
    await runPollLoop(s.deps)
    expect(s.offsets[0]).toBe(10)
    expect(s.handled).toEqual([10, 11])
    expect(s.saved).toEqual([11, 12])
  })

  it("does not persist an update, or confirm it to Telegram, before its handler has finished", async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const s = setup([[upd(5)], []], { handleUpdate: () => gate })
    const done = runPollLoop(s.deps)
    await tick()
    // Still polling with offset 0: confirming 6 now would drop update 5 if we crashed.
    expect(s.offsets.every((o) => o === 0)).toBe(true)
    expect(s.saved).toEqual([])
    release()
    await done
    expect(s.saved).toEqual([6])
  })

  it("a slow handler does not hold up the next long poll, and does not confirm early", async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const handled: number[] = []
    const s = setup([[upd(1)], [], [upd(2)]], {
      handleUpdate: async (u) => {
        handled.push(u.update_id)
        if (u.update_id === 1) await gate
      },
    })
    const done = runPollLoop(s.deps)
    await tick()
    // Further polls happened while update 1 is still being handled, still at offset 0.
    expect(s.offsets.length).toBeGreaterThanOrEqual(2)
    expect(s.offsets.every((o) => o === 0)).toBe(true)
    expect(s.saved).toEqual([])
    release()
    await done
    expect(handled).toEqual([1, 2])
    expect(s.saved).toEqual([2, 3])
  })

  it("a failing handler is logged without its message, the rest of the batch still runs, and the offset moves on", async () => {
    const s = setup([[upd(1), upd(2)]], {
      handleUpdate: async (u) => {
        if (u.update_id === 1) throw new Error("secret detail")
      },
    })
    await runPollLoop(s.deps)
    expect(s.logs).toContain("Update handler failed")
    expect(s.logs.join()).not.toContain("secret")
    expect(s.saved).toEqual([2, 3])
  })

  it("logs getUpdates errors (a 409 stays visible) and backs off, resetting after success", async () => {
    const s = setup([new Error("Telegram getUpdates returned HTTP 409"), new Error("Telegram getUpdates request failed"), [], new Error("Telegram getUpdates request failed"), []])
    await runPollLoop(s.deps)
    expect(s.logs).toContain("getUpdates failed: Telegram getUpdates returned HTTP 409. Retrying in 1s")
    expect(s.logs).toContain("getUpdates failed: Telegram getUpdates request failed. Retrying in 2s")
    expect(s.sleeps).toEqual([1000, 2000, 1000])
    expect(s.offsets).toEqual([0, 0, 0, 0, 0])
  })

  it("a saveOffset failure is logged and does not stop the loop", async () => {
    const s = setup([[upd(1)], []], {
      saveOffset: () => {
        throw new Error("disk full")
      },
    })
    await runPollLoop(s.deps)
    expect(s.logs).toContain("Offset save failed")
    expect(s.offsets).toEqual([0, 0])
  })
})

describe("runPollLoop webhook startup", () => {
  async function run(webhookUrl?: string, failWith?: Error) {
    const tg = createFakeTelegram(TOKEN, { webhookUrl, failWith })
    const real = createTelegramApi(TOKEN, tg.fetch)
    const abort = new AbortController()
    const s = setup([], { api: { ...real, getUpdates: async () => (abort.abort(), []) }, signal: abort.signal })
    await runPollLoop(s.deps)
    return { tg, logs: s.logs }
  }

  it("calls deleteWebhook once and logs No webhook", async () => {
    const { tg, logs } = await run()
    expect(tg.of("deleteWebhook")).toHaveLength(1)
    expect(logs[0]).toBe("No webhook")
  })

  it("logs Cleared a webhook without printing its URL", async () => {
    const { tg, logs } = await run("https://example.com/hook-secret")
    expect(tg.of("deleteWebhook")).toHaveLength(1)
    expect(logs[0]).toBe("Cleared a webhook")
    expect(logs.join()).not.toContain("example.com")
  })

  it("fails open: a failed deleteWebhook is logged and polling still starts", async () => {
    const abort = new AbortController()
    const s = setup([], {
      api: {
        hasWebhook: async () => true,
        deleteWebhook: async () => {
          throw new Error("Telegram deleteWebhook request failed")
        },
        getUpdates: async () => (abort.abort(), []),
      },
      signal: abort.signal,
    })
    await runPollLoop(s.deps)
    expect(s.logs[0]).toBe("deleteWebhook failed")
  })

  it("a 409 from a real api client reaches the log", async () => {
    const conflict: typeof fetch = async (input) =>
      String(input).endsWith("/getUpdates") ? new Response("{}", { status: 409 }) : new Response(JSON.stringify({ ok: true, result: { url: "" } }))
    const abort = new AbortController()
    const s = setup([], { api: createTelegramApi(TOKEN, conflict), signal: abort.signal, sleep: async () => abort.abort() })
    await runPollLoop(s.deps)
    expect(s.logs).toEqual(["No webhook", "getUpdates failed: Telegram getUpdates returned HTTP 409. Retrying in 1s"])
  })
})

describe("runPollLoop dedupe by update_id", () => {
  it("a second poll returning the same update after its handle finished is not handled again", async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const handled: number[] = []
    let second!: () => void
    const secondPoll = new Promise<void>((r) => (second = r))
    let calls = 0
    const abort = new AbortController()
    const s = setup([], {
      signal: abort.signal,
      api: {
        hasWebhook: async () => false,
        deleteWebhook: async () => {},
        getUpdates: async () => {
          calls++
          if (calls === 1) return [upd(5)]
          if (calls === 2) {
            // In flight at the old offset while update 5 is handled, returns after it finished.
            await secondPoll
            return [upd(5)]
          }
          if (calls === 3) return [upd(6)]
          abort.abort()
          return []
        },
      },
      handleUpdate: async (u) => {
        handled.push(u.update_id)
        if (u.update_id === 5) await gate
      },
    })
    const done = runPollLoop(s.deps)
    await tick()
    release()
    await tick()
    second()
    await done
    expect(handled).toEqual([5, 6])
    expect(s.saved).toEqual([6, 7])
  })

  it("the same payload delivered twice in a row is handled once", async () => {
    const s = setup([[upd(5)], [upd(5)], []])
    await runPollLoop(s.deps)
    expect(s.handled).toEqual([5])
    expect(s.saved).toEqual([6])
  })

  it("never handles an update_id below the loaded offset", async () => {
    const s = setup([[upd(3), upd(9), upd(10)], []], { loadOffset: () => 10 })
    await runPollLoop(s.deps)
    expect(s.handled).toEqual([10])
  })

  it("stops and logs when the poller lock is lost", async () => {
    const s = setup([[], []], { stillOwnsLock: () => false })
    await runPollLoop(s.deps)
    expect(s.logs).toContain("Lost the poller lock, exiting")
    expect(s.offsets).toEqual([])
  })
})
