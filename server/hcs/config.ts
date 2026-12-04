import { readFileSync } from "node:fs"

export const TOPIC_ID_RE = /^0\.0\.\d+$/

export const CONFIG_PATH = new URL("../../hcs.config.json", import.meta.url)

// Thrown when Hedera env is missing or malformed. The message names the variable, never its value.
export class HcsConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "HcsConfigError"
  }
}

type Env = Record<string, string | undefined>

export function readConfigTopicId(): string | null {
  const parsed: { topicId?: string | null } = JSON.parse(readFileSync(CONFIG_PATH, "utf8"))
  return parsed.topicId ?? null
}

// HEDERA_TOPIC_ID overrides hcs.config.json. Null when neither is set.
export function resolveTopicId(env: Env, configTopicId: string | null): string | null {
  const fromEnv = env.HEDERA_TOPIC_ID
  if (fromEnv) {
    if (!TOPIC_ID_RE.test(fromEnv)) throw new HcsConfigError("HEDERA_TOPIC_ID is malformed")
    return fromEnv
  }
  if (configTopicId !== null && !TOPIC_ID_RE.test(configTopicId)) {
    throw new HcsConfigError("hcs.config.json topicId is malformed")
  }
  return configTopicId
}

export function planTopicCreate(
  env: Env,
  configTopicId: string | null,
): { create: false; topicId: string } | { create: true } {
  const topicId = resolveTopicId(env, configTopicId)
  return topicId === null ? { create: true } : { create: false, topicId }
}
