// Entry point: `pnpm bot`. Long polling, no webhook, so it needs an always-on Node host.
// The only file here without unit tests; everything it wires up is tested. One poller at a time (lock held by this process).
import { ADDRESS_RE, fetchPortfolio } from "../../src/lib/hyperliquid.ts"
import { agentIdentity, resolveIdentity } from "../ens/ens.ts"
import { DEFAULT_ETH_RPC_URL } from "../eth.ts"
import { createTelegramApi } from "./api.ts"
import { makeTelegramAuditOnEvent } from "./auditHook.ts"
import { createBot } from "./bot.ts"
import { explainWith } from "./explain.ts"
import { acquireLock, defaultLockFile } from "./lock.ts"
import { DEFAULT_OFFSET_FILE, loadOffset, saveOffset } from "./offset.ts"
import { runPollLoop } from "./pollLoop.ts"

const log = (line: string) => console.log(`${new Date().toISOString()} ${line}`)
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set. See .env.example.")
  process.exit(1)
}

// One getUpdates consumer only: a second one would get HTTP 409 and split the updates.
let lock: Awaited<ReturnType<typeof acquireLock>>
try {
  lock = await acquireLock(process.env.TELEGRAM_LOCK_FILE || defaultLockFile())
} catch (e) {
  log(e instanceof Error ? e.message : "Could not take the lock file")
  process.exit(1)
}
process.on("exit", () => lock.release())

const watched = (process.env.TELEGRAM_WATCH_ADDRESSES ?? "")
  .split(",")
  .map((a) => a.trim())
  .filter(Boolean)
const valid = watched.filter((a) => ADDRESS_RE.test(a))
if (valid.length < watched.length) log(`Skipping ${watched.length - valid.length} invalid address(es) in TELEGRAM_WATCH_ADDRESSES`)

const pollSeconds = Math.max(15, Number(process.env.TELEGRAM_POLL_SECONDS) || 60)
const api = createTelegramApi(token, fetch)
const audit = makeTelegramAuditOnEvent(process.env, log)
const bot = createBot({
  ownerChatId: process.env.TELEGRAM_OWNER_CHAT_ID ?? "",
  api,
  loadPortfolio: (address) => fetchPortfolio(address, AbortSignal.timeout(15_000)),
  // Display only, read-only eth_calls over the shared keyless RPC; any miss or failure is null (short address / "Midbook").
  resolveName: async (address) => {
    const r = await resolveIdentity(address, { fetch, rpcUrl: process.env.MIDBOOK_ETH_RPC_URL || DEFAULT_ETH_RPC_URL })
    return r.ok ? (r.identity?.name ?? null) : null
  },
  // Same as POST /api/explain: the LLM path only when OPENROUTER_API_KEY is set, else the rule-based text.
  explain: explainWith({ OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY, MIDBOOK_LLM_MODEL: process.env.MIDBOOK_LLM_MODEL }, fetch),
  agentName: async () => (await agentIdentity(process.env, { fetch })).ens?.name ?? null,
  now: Date.now,
  log,
  ...audit,
})

// One-shot test hook, default off: only the exact value "1" sends a demo draft.
if (process.env.TELEGRAM_DEMO_ALERT === "1") {
  try {
    const messageId = await bot.sendDemoAlert()
    if (messageId !== undefined) log(`Demo alert delivered message_id=${messageId}`)
  } catch {
    log("Demo alert failed")
  }
}

let polling = false
async function pollAlerts() {
  if (polling) return
  polling = true
  for (const address of valid) {
    try {
      await bot.pollOnce(address)
    } catch {
      log("Alert poll failed")
    }
  }
  polling = false
}

log(`Midbook Telegram bot started. Watching ${valid.length} address(es) every ${pollSeconds}s.`)
void pollAlerts() // own timer, never awaited by the getUpdates loop
setInterval(pollAlerts, pollSeconds * 1000)

// Exit now on a signal; the exit hook frees the lock. A cut-short update replays (at-least-once).
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => process.exit(0))
const offsetFile = process.env.TELEGRAM_OFFSET_FILE || DEFAULT_OFFSET_FILE
await runPollLoop({
  api,
  handleUpdate: bot.handleUpdate,
  loadOffset: () => loadOffset(offsetFile),
  saveOffset: (n) => saveOffset(offsetFile, n),
  log,
  sleep,
  stillOwnsLock: lock.held,
})
// The loop only returns here if it lost the lock: stop the alert timer too.
process.exit(lock.held() ? 0 : 1)
