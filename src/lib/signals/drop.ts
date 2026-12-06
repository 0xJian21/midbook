// A signal dragged from the right panel (a news story or a Polymarket market) onto the chat. The payload crosses a
// drag-and-drop boundary, so it is parsed like any untrusted input: a news story must pass the attach check, a
// market keeps only its question and odds, which become plain chat text.
import { isAttachedSource } from "./attach"
import type { AttachedSource } from "./types"

export const SIGNAL_MIME = "application/x-midbook-signal"

export type MarketSignal = { question: string; outcome: string; price: number }
export type Signal = { kind: "news"; source: AttachedSource } | { kind: "market"; market: MarketSignal }

export function parseSignal(raw: string): Signal | null {
  let x: unknown
  try {
    x = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof x !== "object" || x === null) return null
  const r = x as Record<string, unknown>
  if (r.kind === "news" && isAttachedSource(r.source)) return { kind: "news", source: r.source }
  if (r.kind === "market" && typeof r.market === "object" && r.market !== null) {
    const m = r.market as Record<string, unknown>
    if (
      typeof m.question === "string" &&
      m.question.trim() !== "" &&
      m.question.length <= 200 &&
      typeof m.outcome === "string" &&
      m.outcome.length <= 40 &&
      typeof m.price === "number" &&
      m.price >= 0 &&
      m.price <= 1
    ) {
      return { kind: "market", market: { question: m.question.trim(), outcome: m.outcome, price: m.price } }
    }
  }
  return null
}

// What the chat is asked when a market lands in it: the prediction-market hedge, about that question.
export const marketPrompt = (m: MarketSignal) =>
  `Hedge with a prediction market: "${m.question}" (${m.outcome} ${Math.round(m.price * 100)}%)`
