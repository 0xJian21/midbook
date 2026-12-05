// Browser side of Explain: POST /api/explain. The server answers rule-based text without an LLM key.
import type { ExplainInput, Explanation } from "./explain"

export async function requestExplanation(
  input: ExplainInput,
  signal?: AbortSignal,
): Promise<Explanation & { model?: string }> {
  const res = await fetch("/api/explain", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input }),
    signal,
  })
  if (!res.ok) throw new Error(`Explain service returned HTTP ${res.status}`)
  return res.json()
}
