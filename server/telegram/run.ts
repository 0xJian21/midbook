// Entry point: `pnpm bot`. Long polling, no webhook, so it needs an always-on Node host.
// The only file here without unit tests; everything it wires up is tested.
import { ADDRESS_RE, fetchPortfolio } from "../../src/lib/hyperliquid.ts"
import { createTelegramApi } from "./api.ts"
import { createBot } from "./bot.ts"

const log = (line: string) => console.log(`${new Date().toISOString()} ${line}`)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set. See .env.example.")
  process.exit(1)
}

const watched = (process.env.TELEGRAM_WATCH_ADDRESSES ?? "")
  .split(",")
  .map((a) => a.trim())
  .filter(Boolean)
const valid = watched.filter((a) => ADDRESS_RE.test(a))
if (valid.length < watched.length) log(`Skipping ${watched.length - valid.length} invalid address(es) in TELEGRAM_WATCH_ADDRESSES`)

const pollSeconds = Math.max(15, Number(process.env.TELEGRAM_POLL_SECONDS) || 60)
const api = createTelegramApi(token, fetch)
const bot = createBot({
  ownerChatId: process.env.TELEGRAM_OWNER_CHAT_ID ?? "",
  api,
  loadPortfolio: (address) => fetchPortfolio(address, AbortSignal.timeout(15_000)),
  now: Date.now,
  log,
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
void pollAlerts()
setInterval(pollAlerts, pollSeconds * 1000)

let offset = 0
let backoffMs = 1000
while (true) {
  try {
    const updates = await api.getUpdates(offset, 25)
    backoffMs = 1000
    for (const update of updates) {
      offset = update.update_id + 1
      try {
        await bot.handleUpdate(update)
      } catch {
        log("Update handler failed")
      }
    }
  } catch {
    log(`getUpdates failed, retrying in ${backoffMs / 1000}s`)
    await sleep(backoffMs)
    backoffMs = Math.min(backoffMs * 2, 60_000)
  }
}
