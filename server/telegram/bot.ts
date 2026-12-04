// The Telegram bot core. Pure of I/O: the API, the portfolio loader, the clock and the log are
// all injected. Read-only: nothing here signs, holds a key or talks to the exchange.
import { groupLegs } from "../../src/lib/hedge.ts"
import { ADDRESS_RE, type Portfolio } from "../../src/lib/hyperliquid.ts"
import type { TelegramApi, Update } from "./api.ts"
import { formatStatus } from "./status.ts"

export type BotDeps = {
  // Empty or non-numeric means the bot is fail-closed and accepts nothing.
  ownerChatId: string
  api: TelegramApi
  loadPortfolio: (address: string) => Promise<Portfolio>
  now: () => number
  log: (line: string) => void
}

const HELP = [
  "Midbook is read-only. Nothing is ever sent to the exchange.",
  "/status <address>: hedge groups, drift, funding and liquidation distance for a Hyperliquid address.",
].join("\n")

const USAGE = "Usage: /status 0x… (a 42-character Hyperliquid address)."
const READ_FAILED = "Couldn't read Hyperliquid, nothing changed."

// Owner ids are Telegram user ids: positive safe integers. Anything else accepts nothing.
function parseOwner(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null
  const id = Number(raw.trim())
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function createBot(deps: BotDeps) {
  const { api, loadPortfolio, log } = deps
  const owner = parseOwner(deps.ownerChatId)
  const waitingLogged = new Set<number>()

  // The chat id and the update type are all that is ever logged about an ignored update.
  function logIgnored(update: Update) {
    const type = update.message ? "message" : update.callback_query ? "callback_query" : "other"
    const id = update.message?.chat.id ?? update.callback_query?.message?.chat.id
    const chat = typeof id === "number" && Number.isSafeInteger(id) ? String(id) : "unknown"
    if (owner === null) {
      if (waitingLogged.has(Number(chat))) return
      waitingLogged.add(Number(chat))
      log(`Waiting for owner: ignored chat id ${chat} (${type})`)
    } else {
      log(`Ignored ${type} from chat id ${chat}`)
    }
  }

  // Accepted only when both the chat and the sender are the owner.
  const fromOwner = (chatId: number | undefined, fromId: number | undefined) =>
    owner !== null && chatId === owner && fromId === owner

  async function onMessage(chatId: number, text: string) {
    const [command, arg] = text.trim().split(/\s+/)
    if (command?.split("@")[0] === "/status") {
      if (!arg || !ADDRESS_RE.test(arg)) return api.sendMessage(chatId, USAGE)
      let portfolio: Portfolio
      try {
        portfolio = await loadPortfolio(arg)
      } catch {
        log("Hyperliquid read failed")
        return api.sendMessage(chatId, READ_FAILED)
      }
      return api.sendMessage(chatId, formatStatus(arg, groupLegs(portfolio.positions, portfolio.balances, portfolio.markets)))
    }
    // /start and anything else: message text is data, never instructions.
    return api.sendMessage(chatId, HELP)
  }

  async function handleUpdate(update: Update): Promise<void> {
    const m = update.message
    if (m && fromOwner(m.chat.id, m.from?.id)) return onMessage(m.chat.id, m.text ?? "")
    logIgnored(update)
  }

  return { handleUpdate }
}
