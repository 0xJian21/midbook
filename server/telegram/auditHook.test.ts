import { describe, expect, it, vi } from "vitest"
import { toDraftAuditEvent } from "../../src/lib/audit/draftEvents"
import type { DraftEvent } from "../../src/lib/draft"
import type { AuditService, PostResult } from "../hcs/service"
import type { Update } from "./api"
import { createTelegramApi } from "./api"
import { createAuditHook, makeTelegramAuditOnEvent } from "./auditHook"
import { createBot } from "./bot"
import { createFakeTelegram } from "./fakeTelegram"
import { ADDRESS, demoPortfolio } from "./fixtures"

const TOKEN = "987654:TEST-token-not-real"
const OWNER = 1001
const flush = () => new Promise<void>((r) => setImmediate(r))

const cb = (data: string, from = OWNER, id = "q1"): Update => ({
  update_id: 2,
  callback_query: { id, from: { id: from }, data, message: { message_id: 100, chat: { id: OWNER, type: "private" } } },
} as Update)

function setup(post?: AuditService["post"]) {
  const tg = createFakeTelegram(TOKEN)
  const logs: string[] = []
  const posted = vi.fn(post ?? (async (): Promise<PostResult> => ({ ok: false, error: "not_configured" })))
  const service: AuditService = { list: async () => { throw new Error("unused") }, post: posted }
  // Records every DraftEvent so the expected audit event comes from the shared mapper.
  const seen: { e: DraftEvent; scope: "demo" | "live" }[] = []
  const wrap = (scope: "demo" | "live") => {
    const hook = createAuditHook(service, scope, (l) => logs.push(l))
    return (e: DraftEvent) => {
      seen.push({ e, scope })
      return hook(e)
    }
  }
  const bot = createBot({
    ownerChatId: String(OWNER),
    api: createTelegramApi(TOKEN, tg.fetch),
    loadPortfolio: async () => demoPortfolio(),
    now: () => Date.UTC(2026, 11, 4, 9, 30, 0),
    log: (l) => logs.push(l),
    onEvent: wrap("live"),
    onDemoEvent: wrap("demo"),
  })
  const expected = () => seen.map((s) => toDraftAuditEvent(s.e, s.scope))
  const buttons = (n: number) => tg.of("sendMessage")[n].body.reply_markup.inline_keyboard[0] as { callback_data: string }[]
  return { tg, logs, bot, posted, seen, expected, buttons }
}

describe("Telegram audit hook", () => {
  it.each([
    ["Approve", 0, "approved"],
    ["Reject", 1, "rejected"],
  ] as const)("%s on a demo draft posts drafted then %s, via decideAndEmit and the shared mapper", async (_n, btn, status) => {
    const { tg, bot, posted, seen, expected, buttons } = setup()
    await bot.sendDemoAlert()
    await bot.handleUpdate(cb(buttons(0)[btn].callback_data))
    await flush()
    expect(seen.map((s) => s.e.type)).toEqual(["drafted", status])
    expect(seen[1].e.draft.status).toBe(status)
    expect(seen[1].e.draft.decidedAt).toBe(Date.UTC(2026, 11, 4, 9, 30, 0))
    expect(posted).toHaveBeenCalledTimes(2)
    expect(posted.mock.calls.map((c) => c[0])).toEqual(expected())
    expect(posted.mock.calls[1][0]).toEqual(toDraftAuditEvent({ type: status, draft: seen[1].e.draft }, "demo"))
    expect(tg.of("answerCallbackQuery").at(-1)!.body.text).toBe(status === "approved" ? "Approved" : "Rejected")
  })

  it("live drafts from pollOnce post as live, a denied draft as kind denied, never approvable", async () => {
    const { tg, bot, posted, seen, expected, buttons } = setup()
    await bot.pollOnce(ADDRESS)
    await flush()
    const events = posted.mock.calls.map((c) => c[0])
    expect(events).toEqual(expected())
    expect(events.every((e) => e.type === "draft_event" && e.scope === "live")).toBe(true)
    const kinds = events.map((e) => (e.type === "draft_event" ? e.kind : ""))
    expect(kinds).toContain("denied")
    expect(kinds).not.toContain("approved")

    const denied = seen.findIndex((s) => s.e.draft.decision.kind === "deny")
    const deniedButtons = buttons(denied)
    expect(deniedButtons).toHaveLength(1)
    const before = posted.mock.calls.length
    await bot.handleUpdate(cb(deniedButtons[0].callback_data.replace("r:", "a:")))
    await flush()
    expect(posted).toHaveBeenCalledTimes(before)
    expect(tg.of("answerCallbackQuery").at(-1)!.body.text).toBe("Not allowed")
  })

  it("dismissing a denied intent posts no approved or rejected record", async () => {
    const { tg, bot, posted, seen, buttons } = setup()
    await bot.pollOnce(ADDRESS)
    await flush()
    const denied = seen.findIndex((s) => s.e.draft.decision.kind === "deny")
    const before = posted.mock.calls.length
    await bot.handleUpdate(cb(buttons(denied)[0].callback_data))
    await flush()
    expect(seen.at(-1)!.e.draft.status).toBe("rejected")
    expect(posted).toHaveBeenCalledTimes(before)
    expect(tg.of("answerCallbackQuery").at(-1)!.body.text).toBe("Rejected")
  })

  it("a second press posts nothing more", async () => {
    const { bot, posted, buttons } = setup()
    await bot.sendDemoAlert()
    const [a, r] = buttons(0)
    await bot.handleUpdate(cb(a.callback_data))
    await flush()
    const n = posted.mock.calls.length
    await bot.handleUpdate(cb(a.callback_data, OWNER, "q2"))
    await bot.handleUpdate(cb(r.callback_data, OWNER, "q3"))
    await flush()
    expect(posted).toHaveBeenCalledTimes(n)
  })

  it("a non-owner callback posts nothing", async () => {
    const { bot, posted, buttons } = setup()
    await bot.sendDemoAlert()
    await flush()
    const n = posted.mock.calls.length
    await bot.handleUpdate(cb(buttons(0)[0].callback_data, 555))
    await flush()
    expect(posted).toHaveBeenCalledTimes(n)
  })

  it.each([
    ["rejects", async (): Promise<PostResult> => { throw new Error("boom with secret-ish text") }, "post_threw"],
    ["returns not_configured", async (): Promise<PostResult> => ({ ok: false, error: "not_configured" }), "not_configured"],
  ])("a post that %s is logged by code only and the decision still lands", async (_n, post, code) => {
    const { tg, bot, logs, buttons, seen } = setup(post)
    await bot.sendDemoAlert()
    await bot.handleUpdate(cb(buttons(0)[0].callback_data))
    await flush()
    expect(seen.at(-1)!.e.draft.status).toBe("approved")
    expect(tg.of("editMessageText")).toHaveLength(1)
    expect(tg.of("answerCallbackQuery").at(-1)!.body.text).toBe("Approved")
    expect(logs).toContain(`Audit post failed kind=approved error=${code}`)
    expect(logs.join()).not.toContain("secret")
  })

  it("logs success with the kind only", async () => {
    const { bot, logs } = setup(async (event) => ({ ok: true, topicId: "0.0.1", sequenceNumber: 1, consensusTimestamp: null, ts: "t", event }))
    await bot.sendDemoAlert()
    await flush()
    expect(logs).toContain("Audit posted kind=drafted")
  })
})

describe("makeTelegramAuditOnEvent", () => {
  it("logs Audit not configured once and still returns hooks when no topic is set", async () => {
    const logs: string[] = []
    const submit = vi.fn()
    const { onEvent, onDemoEvent } = makeTelegramAuditOnEvent({}, (l) => logs.push(l), { client: { submitMessage: submit }, configTopicId: () => null })
    expect(logs).toEqual(["Audit not configured"])
    expect(typeof onEvent).toBe("function")
    expect(typeof onDemoEvent).toBe("function")
  })

  it("a malformed topic id is treated as not configured, not a crash", () => {
    const logs: string[] = []
    makeTelegramAuditOnEvent({ HEDERA_TOPIC_ID: "nope" }, (l) => logs.push(l), { client: { submitMessage: vi.fn() }, configTopicId: () => null })
    expect(logs).toEqual(["Audit not configured"])
  })

  it("submits through the injected client when a topic is set", async () => {
    const logs: string[] = []
    const submit = vi.fn(async (_topicId: string, _message: string) => ({ sequenceNumber: 7, consensusTimestamp: null }))
    const { onDemoEvent } = makeTelegramAuditOnEvent({}, (l) => logs.push(l), { client: { submitMessage: submit }, configTopicId: () => "0.0.123" })
    const tg = createFakeTelegram(TOKEN)
    const bot = createBot({
      ownerChatId: String(OWNER),
      api: createTelegramApi(TOKEN, tg.fetch),
      loadPortfolio: async () => demoPortfolio(),
      now: () => 1_000,
      log: () => {},
      onDemoEvent,
    })
    await bot.sendDemoAlert()
    await flush()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0][0]).toBe("0.0.123")
    expect(logs).toEqual(["Audit posted kind=drafted"])
  })

  it("a missing or garbled config file is treated as not configured, not a crash", () => {
    const logs: string[] = []
    const throwing = () => {
      throw Object.assign(new Error("ENOENT: no such file or directory, open hcs.config.json"), { code: "ENOENT" })
    }
    const hooks = makeTelegramAuditOnEvent({}, (l) => logs.push(l), { client: { submitMessage: vi.fn() }, configTopicId: throwing })
    expect(logs).toEqual(["Audit not configured"])
    expect(typeof hooks.onEvent).toBe("function")
    logs.length = 0
    const garbled = () => { throw new SyntaxError("Expected property name or '}' in JSON") }
    makeTelegramAuditOnEvent({}, (l) => logs.push(l), { client: { submitMessage: vi.fn() }, configTopicId: garbled })
    expect(logs).toEqual(["Audit not configured"])
  })
})

describe("Telegram audit hook follow-ups", () => {
  it("a live poll and a demo alert in the same millisecond keep live and demo scopes", async () => {
    const { bot, posted, seen } = setup()
    await bot.pollOnce(ADDRESS)
    await bot.sendDemoAlert()
    await flush()
    const scopes = posted.mock.calls.map((c) => c[0]).filter((e) => e.type === "draft_event").map((e) => [e.kind, e.scope, e.eventId])
    expect(scopes.some((s) => s[1] === "live")).toBe(true)
    expect(scopes.some((s) => s[1] === "demo")).toBe(true)
    const demo = seen.filter((s) => s.scope === "demo")
    const live = seen.filter((s) => s.scope === "live")
    expect(demo.length).toBeGreaterThan(0)
    expect(live.length).toBeGreaterThan(0)
    // Same clock, so draft ids may match; scope must still be distinct.
    expect(demo.every((s) => s.scope === "demo")).toBe(true)
    expect(live.every((s) => s.scope === "live")).toBe(true)
  })

  it("a hook that cannot map the event does not throw to the caller", async () => {
    const logs: string[] = []
    const hook = createAuditHook({ list: async () => { throw new Error("unused") }, post: async () => ({ ok: false, error: "not_configured" }) }, "live", (l) => logs.push(l))
    await expect(hook({ type: "drafted", draft: { decision: null } as never })).resolves.toBeUndefined()
    expect(logs).toEqual(["Audit post failed error=post_threw"])
  })
})
