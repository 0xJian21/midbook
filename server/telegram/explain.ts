// /explain for Telegram: the console's three-part explanation (What's off / Why it matters /
// Safe to ignore) as plain text. The bot sends no parse_mode, so on-chain names need no escaping.
import { DATA_SOURCE_LABEL } from "../../src/lib/demo.ts"
import { templateExplanation, type ExplainInput, type Explanation } from "../../src/lib/explain.ts"
import { handleExplain, type ExplainEnv } from "../explain.ts"

export type ExplainResult = Explanation & { model?: string }
export type ExplainFn = (input: ExplainInput) => Promise<ExplainResult>

// The same server path as POST /api/explain: the LLM with its reply guard when a key is set, the
// rule-based text otherwise. handleExplain refuses only an input it cannot validate (for example a
// coin name of 64+ characters); the console shows the rule-based text then, and so does this.
export const explainWith =
  (env: ExplainEnv, fetchImpl: typeof fetch): ExplainFn =>
  async (input) => {
    const { status, json } = await handleExplain({ input }, env, fetchImpl)
    return status === 200 ? (json as ExplainResult) : templateExplanation(input)
  }

export function formatExplain(who: string, items: { underlying: string; explanation: ExplainResult }[]): string {
  const head = `Midbook explain for ${who}\nData: ${DATA_SOURCE_LABEL.live}`
  if (items.length === 0) return `${head}\n\nNo hedge groups found: no spot balance or perp position.`
  const body = items.map(({ underlying, explanation: e }) =>
    [
      `${underlying} (${e.source === "llm" ? `AI explanation, ${e.model}` : "Rule-based explanation"})`,
      `What's off: ${e.whatsOff}`,
      `Why it matters: ${e.whyItMatters}`,
      `Safe to ignore: ${e.safeToIgnore}`,
    ].join("\n"),
  )
  return `${head}\n\n${body.join("\n\n")}`
}
