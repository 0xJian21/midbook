import {
  buildMessages,
  parseExplanation,
  templateExplanation,
  type Account,
  type ExplainInput,
  type NetPnl,
  type Term,
} from "../src/lib/explain.ts"
import type { AttachedSource } from "../src/lib/signals/types.ts"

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

const FIELDS: Record<Exclude<keyof ExplainInput, "thresholds" | "netPnl" | "account" | "sources">, (v: unknown) => boolean> = {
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

const isString = (v: unknown) => typeof v === "string" && v.length < MAX_STRING

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)

const TERMS = ["fundingEarnedUsd", "perpUnrealizedPnlUsd", "lendingYieldUsd", "feesUsd", "slippageUsd"] as const

// Each helper returns a rebuilt object from known fields only, or null when anything is off.
function parseTerm(v: unknown): Term | null {
  if (!isObject(v) || !isNumberOrNull(v.value) || !isString(v.status)) return null
  return { value: v.value as number | null, status: v.status as Term["status"] }
}

function parseNetPnl(v: unknown): NetPnl | null {
  if (!isObject(v)) return null
  const terms = TERMS.map((k) => parseTerm(v[k]))
  const n = v.netPnlUsd
  const missing = v.missingTerms
  if (terms.includes(null) || !isObject(n) || n.value !== null || !isString(n.status)) return null
  if (!Array.isArray(missing) || !missing.every(isString)) return null
  const [fundingEarnedUsd, perpUnrealizedPnlUsd, lendingYieldUsd, feesUsd, slippageUsd] = terms as Term[]
  return {
    fundingEarnedUsd,
    perpUnrealizedPnlUsd,
    lendingYieldUsd,
    feesUsd,
    slippageUsd,
    netPnlUsd: { value: null, status: n.status as NetPnl["netPnlUsd"]["status"] },
    missingTerms: missing as string[],
  }
}

function parseAccount(v: unknown): Account | null {
  if (!isObject(v)) return null
  const l = v.leverage
  const leverageOk = l === null || (isObject(l) && isFiniteNumber(l.value) && isString(l.type))
  if (
    !isFiniteNumber(v.accountValueUsd) ||
    !isFiniteNumber(v.marginUsedUsd) ||
    !isNumberOrNull(v.marginUsedPct) ||
    !isNumberOrNull(v.perpNotionalUsd) ||
    !isNumberOrNull(v.spotNotionalUsd) ||
    !leverageOk
  ) {
    return null
  }
  return {
    accountValueUsd: v.accountValueUsd as number,
    marginUsedUsd: v.marginUsedUsd as number,
    marginUsedPct: v.marginUsedPct as number | null,
    leverage: l === null ? null : { value: (l as { value: number }).value, type: (l as { type: string }).type },
    perpNotionalUsd: v.perpNotionalUsd as number | null,
    spotNotionalUsd: v.spotNotionalUsd as number | null,
  }
}

// Attached news sources (optional). Rebuilt from known fields with hard length caps; anything off rejects the body.
export const MAX_SOURCES = 5
const isText = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max

function parseSources(v: unknown): AttachedSource[] | null {
  if (!Array.isArray(v) || v.length > MAX_SOURCES) return null
  const out: AttachedSource[] = []
  for (const s of v) {
    if (!isObject(s) || !isText(s.title, 200) || !isText(s.sourceName, 40) || !isText(s.url, 500)) return null
    if (!/^https:\/\/[^\s]+$/.test(s.url as string)) return null
    if (s.excerpt !== undefined && !(typeof s.excerpt === "string" && s.excerpt.length <= 600)) return null
    if (s.publishedAt !== undefined && s.publishedAt !== null && !isText(s.publishedAt, 40)) return null
    out.push({
      title: s.title as string,
      url: s.url as string,
      sourceName: s.sourceName as string,
      ...(s.excerpt === undefined ? {} : { excerpt: s.excerpt as string }),
      ...(s.publishedAt === undefined ? {} : { publishedAt: s.publishedAt as string | null }),
    })
  }
  return out
}

// Rebuilds the input from known fields only, so nothing extra reaches the prompt.
function parseInput(body: unknown): ExplainInput | null {
  if (!isObject(body) || !isObject(body.input)) return null
  const raw = body.input
  for (const [key, ok] of Object.entries(FIELDS)) if (!ok(raw[key])) return null
  const t = raw.thresholds
  if (!isObject(t) || !isFiniteNumber(t.driftPct) || !isFiniteNumber(t.liqDistancePct)) return null
  const netPnl = parseNetPnl(raw.netPnl)
  const account = parseAccount(raw.account)
  if (!netPnl || !account) return null
  const sources = raw.sources === undefined ? undefined : parseSources(raw.sources)
  if (sources === null) return null
  return {
    ...(Object.fromEntries(Object.keys(FIELDS).map((k) => [k, raw[k]])) as Omit<ExplainInput, "thresholds" | "netPnl" | "account">),
    netPnl,
    account,
    thresholds: { driftPct: t.driftPct as number, liqDistancePct: t.liqDistancePct as number },
    ...(sources ? { sources } : {}),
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
