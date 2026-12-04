import { describe, expect, it } from "vitest"
import { createTelegramApi } from "./api"
import { createFakeTelegram } from "./fakeTelegram"

const TOKEN = "123456:TEST-token-not-real"

describe("createTelegramApi", () => {
  it("puts the token only in the URL and sends plain text with no parse_mode", async () => {
    const tg = createFakeTelegram(TOKEN)
    const api = createTelegramApi(TOKEN, tg.fetch)
    await api.sendMessage(42, "hello <b>x</b>", [[{ text: "Approve", callback_data: "a:1" }]])
    const [c] = tg.calls
    expect(c.url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`)
    expect(c.body).toEqual({
      chat_id: 42,
      text: "hello <b>x</b>",
      reply_markup: { inline_keyboard: [[{ text: "Approve", callback_data: "a:1" }]] },
    })
    expect(JSON.stringify(c.body)).not.toContain(TOKEN)
    expect(JSON.stringify(c.body)).not.toContain("parse_mode")
  })

  it("uses an overridable base URL", async () => {
    const tg = createFakeTelegram(TOKEN)
    await createTelegramApi(TOKEN, tg.fetch, "http://localhost:9999").answerCallbackQuery("q1", "Intent expired")
    expect(tg.calls[0].url).toBe(`http://localhost:9999/bot${TOKEN}/answerCallbackQuery`)
    expect(tg.calls[0].body).toEqual({ callback_query_id: "q1", text: "Intent expired" })
  })

  it("getUpdates passes offset and long-poll timeout and returns the updates", async () => {
    const tg = createFakeTelegram(TOKEN)
    tg.queue({ update_id: 5, message: { chat: { id: 1, type: "private" }, text: "hi" } })
    const updates = await createTelegramApi(TOKEN, tg.fetch).getUpdates(5, 25)
    expect(updates.map((u) => u.update_id)).toEqual([5])
    expect(tg.calls[0].body).toEqual({ offset: 5, timeout: 25 })
  })

  it("edits a message", async () => {
    const tg = createFakeTelegram(TOKEN)
    await createTelegramApi(TOKEN, tg.fetch).editMessageText(42, 7, "done")
    expect(tg.calls[0].body).toEqual({ chat_id: 42, message_id: 7, text: "done" })
  })

  it("errors carry neither the URL nor the token", async () => {
    const leaky = new Error(`fetch failed: https://api.telegram.org/bot${TOKEN}/sendMessage`)
    const api = createTelegramApi(TOKEN, createFakeTelegram(TOKEN, { failWith: leaky }).fetch)
    const err = await api.sendMessage(1, "x").catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain(TOKEN)
    expect((err as Error).message).not.toContain("api.telegram.org")
    expect(JSON.stringify(err, Object.getOwnPropertyNames(err))).not.toContain(TOKEN)
  })

  it("a non-ok HTTP status or ok:false is an error without the URL", async () => {
    const wrong = createTelegramApi("other:token", createFakeTelegram(TOKEN).fetch)
    const err = await wrong.sendMessage(1, "x").catch((e: Error) => e)
    expect((err as Error).message).toBe("Telegram sendMessage returned HTTP 401")
  })

  it("a 409 from getUpdates surfaces as HTTP 409 without the URL or token", async () => {
    const conflict: typeof fetch = async () => new Response("{}", { status: 409 })
    const err = await createTelegramApi(TOKEN, conflict).getUpdates(0, 25).catch((e: Error) => e)
    expect((err as Error).message).toBe("Telegram getUpdates returned HTTP 409")
  })

  it("deleteWebhook posts to deleteWebhook; hasWebhook reports a set webhook without exposing its URL", async () => {
    const tg = createFakeTelegram(TOKEN, { webhookUrl: "https://example.com/hook-secret" })
    const api = createTelegramApi(TOKEN, tg.fetch)
    expect(await api.hasWebhook()).toBe(true)
    await api.deleteWebhook()
    expect(tg.of("deleteWebhook")).toHaveLength(1)
    expect(await api.hasWebhook()).toBe(false)
  })

  it("deleteWebhook errors are stripped of the URL like every other method", async () => {
    const leaky = new Error(`fetch failed: https://api.telegram.org/bot${TOKEN}/deleteWebhook`)
    const err = await createTelegramApi(TOKEN, createFakeTelegram(TOKEN, { failWith: leaky }).fetch).deleteWebhook().catch((e: Error) => e)
    expect((err as Error).message).toBe("Telegram deleteWebhook request failed")
  })
})
