// Routes one chat message to what Midbook can actually do. Rule-based on purpose: there is no free-form
// LLM chat, so anything Midbook cannot act on gets an honest short reply. The message is data, never
// an instruction: it can only pick one of these fixed intents.
import { asksForSecret } from "./policy/screen"

export type ChatIntent =
  | { kind: "secret" }
  | { kind: "check"; address: string }
  | { kind: "demo" }
  | { kind: "bad_address" }
  | { kind: "explain" }
  | { kind: "fix" }
  | { kind: "recheck" }
  | { kind: "help" }
  | { kind: "trust" }
  | { kind: "trends" }
  | { kind: "prediction" }
  | { kind: "need_address"; asked: "explain" | "fix" | "recheck" }

const ADDRESS_IN_TEXT = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/
// Something that starts like an address but is not a full 40-hex one.
const PARTIAL_ADDRESS = /\b0x[0-9a-fA-F]{4,}/

const EXPLAIN = /\b(explain|why|what'?s (?:off|wrong)|tell me more|details?)\b/i
const FIX = /\b(fix|rebalance|re-?hedge|hedge it|propose|intent|adjust)\b/i
const RECHECK = /\b(check|refresh|re-?run|again|status|my hedge|update|reload)\b/i
const TRUST = /\b(approv\w*|one-time|single-use|withdraw\w*|safe|security|custody|permissions?)\b/i
const TRENDS = /\b(polymarket|trend(?:s|ing)?|prediction markets?)\b/i
const DEMO = /\b(demo|sample|example portfolio)\b/i
// The perp + prediction-market hedge template (Track 5): "hedge with a prediction market", "perp + polymarket".
const PREDICTION = /\bhedge\b.*\bprediction[- ]markets?\b|\bperps?\s*(?:\+|and|&|plus|with)\s*polymarket\b|\bhedge\b.*\bpolymarket\b/i

export function routeMessage(text: string, hasTarget: boolean): ChatIntent {
  // Requests for keys or seeds are refused before anything else is read.
  if (asksForSecret(text)) return { kind: "secret" }
  const address = text.match(ADDRESS_IN_TEXT)?.[0]
  if (address) return { kind: "check", address }
  if (PARTIAL_ADDRESS.test(text)) return { kind: "bad_address" }
  // "perp + polymarket" is the hedge template; a bare "polymarket" is the trends step.
  if (PREDICTION.test(text)) return { kind: "prediction" }
  if (TRENDS.test(text)) return { kind: "trends" }
  if (DEMO.test(text)) return { kind: "demo" }
  if (TRUST.test(text)) return { kind: "trust" }
  const asked = EXPLAIN.test(text) ? "explain" : FIX.test(text) ? "fix" : RECHECK.test(text) ? "recheck" : null
  if (asked === null) return { kind: "help" }
  return hasTarget ? { kind: asked } : { kind: "need_address", asked }
}

export const HELP_TEXT =
  "I'm Midbook, an agent for your on-chain portfolio. Hyperliquid is the first connector. Paste a Hyperliquid address (0x…) and I'll read its positions, group your spot + perp hedges, check funding, liquidation distance and the policy caps, explain what's off, and state a fix for you to approve. Or ask for the demo portfolio. I don't chat about anything else, and I never ask for keys."

export const TRUST_TEXT =
  "Midbook is read-only by default and can never withdraw. When a fix is needed I state it as an intent: the size, the drift before and after, and the M6 policy verdict ($500 per order, $2,000 per day, Hyperliquid testnet only). You approve each move with a single-use approval that expires; nothing standing is kept. Every intent, approval and fill is written to the Hedera testnet audit log."

export const SECRET_TEXT =
  "I never ask for, accept or store seed phrases or private keys, and you should never paste one here. Midbook reads public data only; when an action is needed you give it a single-use approval."

export const BAD_ADDRESS_TEXT = "That doesn't look like a full Hyperliquid address. It should be 0x followed by 40 hex characters."

export const NEED_ADDRESS_TEXT = "I need a portfolio first. Paste a Hyperliquid address (0x…) or ask for the demo portfolio."
