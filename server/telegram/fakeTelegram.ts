// Test helper: an in-memory Telegram Bot API as a mock fetch. Records every call and serves
// queued updates. No network.
import type { Update } from "./api.ts"

export type Call = { method: string; url: string; body: Record<string, any> }

export function createFakeTelegram(token: string, opts: { failWith?: Error; webhookUrl?: string } = {}) {
  const calls: Call[] = []
  let queue: Update[] = []
  let nextMessageId = 100
  let webhookUrl = opts.webhookUrl ?? ""

  const fetchImpl: typeof fetch = async (input, init) => {
    if (opts.failWith) throw opts.failWith
    const url = String(input)
    const match = url.match(/\/bot([^/]+)\/(\w+)$/)
    if (!match || match[1] !== token) return new Response("{}", { status: 401 })
    const body = JSON.parse(String(init?.body ?? "{}"))
    calls.push({ method: match[2], url, body })
    let result: unknown = true
    if (match[2] === "getUpdates") {
      result = queue.filter((u) => u.update_id >= body.offset)
      queue = queue.filter((u) => u.update_id >= body.offset)
    } else if (match[2] === "getWebhookInfo") {
      result = { url: webhookUrl, pending_update_count: 0 }
    } else if (match[2] === "deleteWebhook") {
      webhookUrl = ""
    } else if (match[2] === "sendMessage") {
      result = { message_id: nextMessageId++ }
    }
    return new Response(JSON.stringify({ ok: true, result }), { status: 200 })
  }

  return {
    fetch: fetchImpl,
    calls,
    queue: (...updates: Update[]) => void (queue = [...queue, ...updates]),
    of: (method: string) => calls.filter((c) => c.method === method),
  }
}
