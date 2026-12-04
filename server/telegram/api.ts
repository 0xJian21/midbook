// Tiny Telegram Bot API client over an injected fetch. Plain text only (no parse_mode), so
// an address or a coin name can never inject markup. The token appears only in the request URL,
// and no error here carries the URL.

export type Button = { text: string; callback_data: string }
export type InlineKeyboard = Button[][]

type Chat = { id: number; type: string }

export type Update = {
  update_id: number
  message?: { chat: Chat; from?: { id: number }; text?: string }
  callback_query?: {
    id: string
    from: { id: number }
    message?: { message_id: number; chat: Chat }
    data?: string
  }
}

export type TelegramApi = {
  getUpdates(offset: number, timeoutSec: number): Promise<Update[]>
  sendMessage(chatId: number, text: string, keyboard?: InlineKeyboard): Promise<number>
  editMessageText(chatId: number, messageId: number, text: string): Promise<void>
  answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void>
  // True if a webhook is set. The webhook URL itself never leaves this module.
  hasWebhook(): Promise<boolean>
  // Long polling and a webhook are exclusive: a set webhook makes getUpdates fail with HTTP 409.
  deleteWebhook(): Promise<void>
}

export const TELEGRAM_BASE_URL = "https://api.telegram.org"

export function createTelegramApi(
  token: string,
  fetchImpl: typeof fetch,
  baseUrl: string = TELEGRAM_BASE_URL,
): TelegramApi {
  async function call<T>(method: string, body: object, timeoutMs: number): Promise<T> {
    let res: Response
    try {
      res = await fetchImpl(`${baseUrl}/bot${token}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      // The underlying error can carry the URL, so it is dropped.
      throw new Error(`Telegram ${method} request failed`)
    }
    if (!res.ok) throw new Error(`Telegram ${method} returned HTTP ${res.status}`)
    let data: { ok?: boolean; result?: T }
    try {
      data = (await res.json()) as { ok?: boolean; result?: T }
    } catch {
      throw new Error(`Telegram ${method} returned an unreadable response`)
    }
    if (data.ok !== true) throw new Error(`Telegram ${method} was rejected`)
    return data.result as T
  }

  const SHORT = 15_000
  return {
    getUpdates: (offset, timeoutSec) =>
      call<Update[]>("getUpdates", { offset, timeout: timeoutSec }, (timeoutSec + 10) * 1000),
    sendMessage: async (chatId, text, keyboard) => {
      const result = await call<{ message_id: number }>("sendMessage", { chat_id: chatId, text, ...(keyboard && { reply_markup: { inline_keyboard: keyboard } }) }, SHORT)
      return result.message_id
    },
    editMessageText: async (chatId, messageId, text) => {
      await call("editMessageText", { chat_id: chatId, message_id: messageId, text }, SHORT)
    },
    answerCallbackQuery: async (callbackQueryId, text) => {
      await call("answerCallbackQuery", { callback_query_id: callbackQueryId, ...(text && { text }) }, SHORT)
    },
    hasWebhook: async () => Boolean((await call<{ url?: string }>("getWebhookInfo", {}, SHORT)).url),
    deleteWebhook: async () => {
      await call("deleteWebhook", {}, SHORT)
    },
  }
}
