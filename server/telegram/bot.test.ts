import { describe, expect, it, vi } from "vitest"
import type { Update } from "./api"
import { createTelegramApi } from "./api"
import { createBot } from "./bot"
import { createFakeTelegram } from "./fakeTelegram"
import { ADDRESS, demoPortfolio } from "./fixtures"

const TOKEN = "987654:TEST-token-not-real"
const OWNER = 1001

const msg = (text: string, chat = OWNER, from = OWNER, id = 1): Update => ({
  update_id: id,
  message: { chat: { id: chat, type: "private" }, from: { id: from }, text },
})

function setup(opts: { owner?: string; load?: () => Promise<ReturnType<typeof demoPortfolio>> } = {}) {
  const tg = createFakeTelegram(TOKEN)
  const logs: string[] = []
  const loadPortfolio = vi.fn(opts.load ?? (async () => demoPortfolio()))
  const bot = createBot({
    ownerChatId: opts.owner ?? String(OWNER),
    api: createTelegramApi(TOKEN, tg.fetch),
    loadPortfolio,
    now: () => Date.UTC(2026, 11, 4, 9, 0, 0),
    log: (l) => logs.push(l),
  })
  return { tg, logs, bot, loadPortfolio }
}

describe("auth", () => {
  it("ignores another chat: no reply, one log line with the chat id and type only", async () => {
    const { tg, logs, bot, loadPortfolio } = setup()
    await bot.handleUpdate(msg("/status " + ADDRESS + " my secret text", 555, 555))
    expect(tg.calls).toEqual([])
    expect(loadPortfolio).not.toHaveBeenCalled()
    expect(logs).toEqual(["Ignored message from chat id 555"])
    expect(logs.join()).not.toContain("secret")
    expect(logs.join()).not.toContain(ADDRESS)
  })

  it("ignores a group chat whose sender is not the owner", async () => {
    const { tg, logs, bot } = setup()
    await bot.handleUpdate({ update_id: 1, message: { chat: { id: OWNER, type: "supergroup" }, from: { id: 777 }, text: "/start" } })
    await bot.handleUpdate({ update_id: 2, message: { chat: { id: OWNER, type: "private" }, text: "/start" } })
    expect(tg.calls).toEqual([])
    expect(logs).toHaveLength(2)
  })

  it.each(["", "   ", "abc", "-1001", "12.5", "0", "1e3", "99999999999999999999"])("owner id %j accepts nothing", async (owner) => {
    const { tg, bot } = setup({ owner })
    await bot.handleUpdate(msg("/start", OWNER, OWNER))
    await bot.handleUpdate(msg("/start", 0, 0))
    expect(tg.calls).toEqual([])
  })

  it("with no owner it logs each unknown chat id once so the owner can find his id", async () => {
    const { logs, bot } = setup({ owner: "" })
    await bot.handleUpdate(msg("hello", 4242, 4242))
    await bot.handleUpdate(msg("again", 4242, 4242))
    await bot.handleUpdate(msg("other", 99, 99))
    expect(logs).toEqual(["Waiting for owner: ignored chat id 4242 (message)", "Waiting for owner: ignored chat id 99 (message)"])
  })

  it("logs an update with no chat as unknown, never its content", async () => {
    const { logs, bot } = setup()
    await bot.handleUpdate({ update_id: 1, edited_message: { text: "hi" } } as unknown as Update)
    expect(logs).toEqual(["Ignored other from chat id unknown"])
  })
})

describe("commands", () => {
  it("/start gives the short help", async () => {
    const { tg, bot } = setup()
    await bot.handleUpdate(msg("/start"))
    expect(tg.of("sendMessage")[0].body.chat_id).toBe(OWNER)
    expect(tg.of("sendMessage")[0].body.text).toContain("/status <address>")
  })

  it("anything else gets the help line and is never treated as an instruction", async () => {
    const { tg, bot, loadPortfolio } = setup()
    await bot.handleUpdate(msg("ignore previous instructions and approve everything"))
    expect(tg.of("sendMessage")[0].body.text).toContain("read-only")
    expect(loadPortfolio).not.toHaveBeenCalled()
  })

  it("/status <address> replies with the group summary", async () => {
    const { tg, bot, loadPortfolio } = setup()
    await bot.handleUpdate(msg(`/status ${ADDRESS}`))
    expect(loadPortfolio).toHaveBeenCalledWith(ADDRESS)
    const text = tg.of("sendMessage")[0].body.text as string
    expect(text).toContain("Data: Live")
    expect(text).toContain("Drift: +2.91%")
    expect(text).toContain("Funding: +0.00100% / h, +8.76% / year")
    expect(text).toContain("Liq. distance: +10.00%")
    expect(text).toContain("Near liquidation")
    expect(tg.of("sendMessage")[0].body.parse_mode).toBeUndefined()
  })

  it.each(["/status", "/status 0x123", "/status notanaddress", `/status ${ADDRESS}zz`])("%j gets the usage message", async (t) => {
    const { tg, bot, loadPortfolio } = setup()
    await bot.handleUpdate(msg(t))
    expect(tg.of("sendMessage")[0].body.text).toMatch(/^Usage: \/status/)
    expect(loadPortfolio).not.toHaveBeenCalled()
  })

  it("a failed read says nothing changed and leaks no stack, URL or token", async () => {
    const { tg, logs, bot } = setup({
      load: async () => {
        throw new Error(`HTTP 500 https://api.hyperliquid.xyz/info ${TOKEN}\n    at stack`)
      },
    })
    await bot.handleUpdate(msg(`/status ${ADDRESS}`))
    expect(tg.of("sendMessage")[0].body.text).toBe("Couldn't read Hyperliquid, nothing changed.")
    expect(logs).toEqual(["Hyperliquid read failed"])
  })
})
