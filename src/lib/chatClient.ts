// Browser side of POST /api/chat: sends one turn and reads the NDJSON events as they arrive. The events mirror
// the chat agent on the server (kept as plain types here, never imported).
import type { Permissions } from "./permissions"
import type { Portfolio } from "./hyperliquid"
import type { NewsItem, TrendingMarket } from "./signals/types"

export type ChatAttachment =
  | { kind: "news"; title: string; sourceName: string; url: string; excerpt?: string; image?: string | null }
  | { kind: "market"; id: string; question: string; outcome: string; price: number; url: string; image?: string | null }
  | { kind: "token"; id: string; symbol: string; name: string; priceUsd: number | null; change24h: number | null; image?: string | null }

export type ToolEventName = "get_positions" | "get_funding" | "get_polymarket" | "get_news" | "quote_uniswap" | "resolve_ens" | "draft_intent" | "hedge_calculator"
export type ToolData = { portfolio?: Portfolio; markets?: TrendingMarket[]; items?: NewsItem[] }

export type ChatEvent =
  | { type: "tool"; id: string; name: ToolEventName; title: string; status: "running" }
  | { type: "tool"; id: string; name: ToolEventName; title: string; status: "ok" | "error"; result: string; detail: string[]; data?: ToolData }
  | { type: "intent"; underlying: string; notionalUsd: number | null }
  | { type: "calculator"; underlying: string; side: "long" | "short"; sizeUsd: number; marketId: string | null }
  | { type: "answer"; text: string; model: string }
  | { type: "error"; error: "upstream_failed" | "token_cap" }
  | { type: "done"; tokens: number }

export type ChatRequest = {
  sessionId: string
  turns: { role: "user" | "assistant"; content: string }[]
  context: { address: string | null; attachments: ChatAttachment[]; rules: Permissions; demo?: boolean }
}

// "fallback": the agent is not set up (no key) or unreachable, so the caller answers with the rule-based chat.
export type StreamOutcome = "streamed" | "fallback" | "rate_limited" | "token_cap"

export async function streamChat(body: ChatRequest, onEvent: (e: ChatEvent) => void, doFetch: typeof fetch = fetch): Promise<StreamOutcome> {
  let res: Response
  try {
    const { attachments, ...rest } = body.context
    // Pictures stay in the browser; the model gets text only.
    const plain = attachments.map(({ image: _image, ...a }) => a)
    res = await doFetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, context: { ...rest, attachments: plain } }) })
  } catch {
    return "fallback"
  }
  if (res.status === 429) {
    const j = (await res.json().catch(() => null)) as { error?: string } | null
    return j?.error === "token_cap" ? "token_cap" : "rate_limited"
  }
  if (!res.ok || !res.body || !(res.headers.get("content-type") ?? "").includes("ndjson")) return "fallback"
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ""
  let any = false
  for (;;) {
    const { value, done } = await reader.read()
    if (value) buf += value
    let nl
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line) continue
      try {
        onEvent(JSON.parse(line) as ChatEvent)
        any = true
      } catch {
        // A torn or foreign line is skipped; the server only writes whole JSON lines.
      }
    }
    if (done) break
  }
  return any ? "streamed" : "fallback"
}
