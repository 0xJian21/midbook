import {
  buildMessages,
  parseExplanation,
  templateExplanation,
  type ExplainInput,
} from "../src/lib/explain.ts"

// Framework-agnostic: a Vite plugin mounts it in dev and preview, and a later deploy can wrap
// the same function in a Node or Hono server.

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

// Fallback slug to set through MIDBOOK_LLM_MODEL if the default is unavailable: google/gemini-3.8-flash
export const DEFAULT_MODEL = "anthropic/claude-haiku-5.5"

export type ExplainEnv = { OPENROUTER_API_KEY?: string; MIDBOOK_LLM_MODEL?: string }

type Result = { status: number; json: unknown }

const MAX_STRING = 64

// Reasoning-capable models spend part of max_tokens thinking, so a low cap truncates the JSON reply.
const MAX_TOKENS = 2000

const isNumberOrNull = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v))
const isBool = (v: unknown) => typeof v === "boolean"
const isFiniteNumber = (v: unknown) => typeof v === "number" && Number.isFinite(v)

const FIELDS: Record<Exclude<keyof ExplainInput, "thresholds">, (v: unknown) => boolean> = {
  underlying: (v) => typeof v === "string" && v.length < MAX_STRING,
  spotSize: isNumberOrNull,
  spotNotionalUsd: isNumberOrNull,
  perpShortSize: isNumberOrNull,
  perpShortNotionalUsd: isNumberOrNull,
  markUsd: isNumberOrNull,
  driftPct: isNumberOrNull,
  driftAlert: isBool,
  fundingHourlyPct: isNumberOrNull,
  fundingAnnualPct: isNumberOrNull,
  fundingReceivedUsd: isNumberOrNull,
  liqPriceUsd: isNumberOrNull,
  liqDistancePct: isNumberOrNull,
  liqAlert: isBool,
  liqDistanceAbsurd: isBool,
  hedged: isBool,
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

// Rebuilds the input from known fields only, so nothing extra reaches the prompt.
function parseInput(body: unknown): ExplainInput | null {
  if (!isObject(body) || !isObject(body.input)) return null
  const raw = body.input
  for (const [key, ok] of Object.entries(FIELDS)) if (!ok(raw[key])) return null
  const t = raw.thresholds
  if (!isObject(t) || !isFiniteNumber(t.driftPct) || !isFiniteNumber(t.liqDistancePct)) return null
  return {
    ...(Object.fromEntries(Object.keys(FIELDS).map((k) => [k, raw[k]])) as Omit<ExplainInput, "thresholds">),
    thresholds: { driftPct: t.driftPct as number, liqDistancePct: t.liqDistancePct as number },
  }
}

// Returns the model's raw text, or null when the call fails or has an unexpected shape.
// The upstream error body is never read into the response.
async function askModel(
  input: ExplainInput,
  model: string,
  key: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  let res: Response
  try {
    res = await fetchImpl(OPENROUTER_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: buildMessages(input), temperature: 0.2, max_tokens: MAX_TOKENS }),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    return null
  }
  if (!res.ok) return null
  let data: unknown
  try {
    data = await res.json()
  } catch {
    return null
  }
  const content = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content
  return typeof content === "string" ? content : null
}

export async function handleExplain(
  body: unknown,
  env: ExplainEnv,
  fetchImpl: typeof fetch,
): Promise<Result> {
  const input = parseInput(body)
  if (!input) return { status: 400, json: { error: "Body must be { input } with a valid explain input." } }

  const key = env.OPENROUTER_API_KEY
  if (key) {
    const model = env.MIDBOOK_LLM_MODEL || DEFAULT_MODEL
    const text = await askModel(input, model, key, fetchImpl)
    const explanation = text === null ? null : parseExplanation(text, input)
    if (explanation) return { status: 200, json: { ...explanation, model } }
  }
  return { status: 200, json: templateExplanation(input) }
}
