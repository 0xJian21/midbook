// The Telegram bot core. Pure of I/O: the API, the portfolio loader, the clock and the log are
// all injected. Read-only: nothing here signs, holds a key or talks to the exchange.
import { DEMO_PORTFOLIO, DATA_SOURCE_LABEL } from "../../src/lib/demo.ts"
import { pct } from "../../src/lib/format.ts"
import { decideAndEmit, describeDraft, draftHedgeFix, ruleLine, type Draft, type OnDraftEvent } from "../../src/lib/draft.ts"
import { DRIFT_ALERT_PCT, groupLegs } from "../../src/lib/hedge.ts"
import { ADDRESS_RE, type Portfolio } from "../../src/lib/hyperliquid.ts"
import { buildExplainInput, templateExplanation } from "../../src/lib/explain.ts"
import { DEFAULT_POLICY_CONFIG } from "../../src/lib/policy/config.ts"
import { INITIAL_POLICY_STATE } from "../../src/lib/policy/policy.ts"
import { evaluateAlerts, INITIAL_ALERT_STATE, type AlertState } from "./alerts.ts"
import type { InlineKeyboard, TelegramApi, Update } from "./api.ts"
import { formatExplain, type ExplainFn } from "./explain.ts"
import { chunkText, formatStatus, whoOf } from "./status.ts"

export type BotDeps = {
  // Empty or non-numeric means the bot is fail-closed and accepts nothing.
  ownerChatId: string
  api: TelegramApi
  loadPortfolio: (address: string) => Promise<Portfolio>
  // M10, optional and display only: a verified ENS name for an address, and the agent's own ENS name. Null when none; must not throw.
  resolveName?: (address: string) => Promise<string | null>
  agentName?: () => Promise<string | null>
  // Explains one group. Defaults to the rule-based text; `pnpm bot` passes explainWith (server/explain.ts).
  explain?: ExplainFn
  now: () => number
  log: (line: string) => void
  // Hook for the audit log (M8): called on drafted, approved and rejected.
  onEvent?: OnDraftEvent
  // Same hook for drafts from sendDemoAlert, so demo drafts are never audited as live.
  onDemoEvent?: OnDraftEvent
}

// Drafts live in memory only. The oldest are dropped past this many.
const MAX_DRAFTS = 50

const help = (agent: string | null) =>
  [
    `${agent ? `Midbook (${agent})` : "Midbook"} is read-only. Nothing is ever sent to the exchange.`,
    "/status <address>: hedge groups, drift, funding and liquidation distance for a Hyperliquid address.",
    "/explain <address> [UNDERLYING]: what's off, why it matters and what is safe to ignore, for each group or the one named.",
  ].join("\n")

const USAGE = "Usage: /status 0x… (a 42-character Hyperliquid address)."
const EXPLAIN_USAGE = "Usage: /explain 0x… [UNDERLYING] (a 42-character Hyperliquid address, then optionally a group such as ETH)."
const READ_FAILED = "Couldn't read Hyperliquid, nothing changed."

// Owner ids are Telegram user ids: positive safe integers with no leading zeros. Anything else accepts nothing.
function parseOwner(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw.trim())) return null
  const id = Number(raw.trim())
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function createBot(deps: BotDeps) {
  const { api, loadPortfolio, now, log } = deps
  const explain: ExplainFn = deps.explain ?? (async (input) => templateExplanation(input))
  // Keyed by the short callback id, not draft.id, so a live and demo draft in the same millisecond
  // cannot steal each other's scope.
  const demoIds = new Set<string>()
  const onEventFor = (callbackId: string): OnDraftEvent => (e) =>
    (demoIds.has(callbackId) ? deps.onDemoEvent : deps.onEvent)?.(e)
  const owner = parseOwner(deps.ownerChatId)
  const waitingLogged = new Set<number>()
  const drafts = new Map<string, Draft>()
  let alertState: AlertState = INITIAL_ALERT_STATE
  let seq = 0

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

  // Null after a failed read, which has already been answered.
  async function read(chatId: number, address: string): Promise<Portfolio | null> {
    try {
      return await loadPortfolio(address)
    } catch {
      log("Hyperliquid read failed")
      await api.sendMessage(chatId, READ_FAILED)
      return null
    }
  }

  // Sequential, so a failed later chunk throws to the caller instead of looking like a full reply.
  async function reply(chatId: number, text: string) {
    for (const chunk of chunkText(text)) await api.sendMessage(chatId, chunk)
  }

  async function onMessage(chatId: number, text: string) {
    const [command, arg, name] = text.trim().split(/\s+/)
    const cmd = command?.split("@")[0]
    if (cmd === "/status") {
      if (!arg || !ADDRESS_RE.test(arg)) return api.sendMessage(chatId, USAGE)
      const portfolio = await read(chatId, arg)
      if (!portfolio) return
      await reply(chatId, formatStatus(arg, groupLegs(portfolio.positions, portfolio.balances, portfolio.markets), (await deps.resolveName?.(arg)) ?? null))
      log("Answered /status")
      return
    }
    if (cmd === "/explain") {
      if (!arg || !ADDRESS_RE.test(arg)) return api.sendMessage(chatId, EXPLAIN_USAGE)
      const portfolio = await read(chatId, arg)
      if (!portfolio) return
      const groups = groupLegs(portfolio.positions, portfolio.balances, portfolio.markets)
      // Exact name first, so case-only differences (kPEPE) still pick the right group.
      const named = name === undefined ? undefined : groups.find((g) => g.underlying === name) ?? groups.find((g) => g.underlying.toLowerCase() === name.toLowerCase())
      if (name !== undefined && !named) {
        const known = groups.map((g) => g.underlying).join(", ") || "none"
        return api.sendMessage(chatId, `No hedge group named ${name.slice(0, 32)} for this address. Groups: ${known}.`)
      }
      const items = await Promise.all(
        (named ? [named] : groups).map(async (g) => ({ underlying: g.underlying, explanation: await explain(buildExplainInput(g, portfolio)) })),
      )
      await reply(chatId, formatExplain(whoOf(arg, (await deps.resolveName?.(arg)) ?? null), items))
      log("Answered /explain")
      return
    }
    // /start and anything else: message text is data, never instructions.
    return api.sendMessage(chatId, help((await deps.agentName?.()) ?? null))
  }

  // Approving or rejecting only records the decision (reusing the M4 rules). Nothing is executed.
  async function onCallback(q: NonNullable<Update["callback_query"]>) {
    const [, action, id] = /^([ar]):([0-9a-z]+)$/.exec(q.data ?? "") ?? []
    const draft = id === undefined ? undefined : drafts.get(id)
    if (!draft) return api.answerCallbackQuery(q.id, "Intent expired")

    const next = decideAndEmit(draft, action === "a" ? "approved" : "rejected", now(), onEventFor(id!))
    if (next === draft) {
      return api.answerCallbackQuery(q.id, draft.status === "drafted" ? "Not allowed" : `Already ${draft.status}`)
    }
    drafts.set(id!, next)
    const verb = next.status === "approved" ? "Approved" : "Rejected"
    const when = new Date(next.decidedAt!).toISOString().slice(0, 16).replace("T", " ")
    if (q.message) {
      await api.editMessageText(
        q.message.chat.id,
        q.message.message_id,
        `${describeDraft(next)}\n\n${verb} at ${when} UTC. Nothing was sent to the exchange.`,
      )
    }
    return api.answerCallbackQuery(q.id, verb)
  }

  // Accepted-update log lines carry the type only (no chat id, no text); their timestamps measure latency.
  async function handleUpdate(update: Update): Promise<void> {
    const m = update.message
    if (m && fromOwner(m.chat.id, m.from?.id)) {
      log("Update received type=message")
      await onMessage(m.chat.id, m.text ?? "")
      return
    }
    const q = update.callback_query
    if (q && fromOwner(q.message?.chat.id, q.from.id)) {
      log("Update received type=callback_query")
      await onCallback(q)
      log("Answered callback")
      return
    }
    logIgnored(update)
  }

  async function postDraft(chatId: number, alertText: string, draft: Draft, demo = false): Promise<number> {
    // `id` is the short callback key. The draft keeps its own `<underlying>-<random>` id, which the audit
    // schema requires for the eventId.
    const id = `${now().toString(36)}${(seq++).toString(36)}`
    const stored = draft
    drafts.set(id, stored)
    if (demo) demoIds.add(id)
    if (drafts.size > MAX_DRAFTS) {
      const evicted = drafts.keys().next().value!
      drafts.delete(evicted)
      demoIds.delete(evicted)
    }
    // M6 already decided a denied draft: no buttons at all. The callback handler refuses it too.
    const keyboard: InlineKeyboard | undefined = stored.decision.kind === "allow"
      ? [[{ text: "Approve", callback_data: `a:${id}` }, { text: "Reject", callback_data: `r:${id}` }]]
      : undefined
    const note = stored.decision.kind === "allow" ? "\nApproving only records your decision. Nothing is sent to the exchange." : ""
    let messageId: number
    try {
      messageId = await api.sendMessage(chatId, `${alertText}\n\nIntent: ${describeDraft(stored)}\n${ruleLine(stored.decision)}${note}`, keyboard)
    } catch (e) {
      // Never delivered: no buttons exist, so the draft must not linger or reach the audit log.
      drafts.delete(id)
      demoIds.delete(id)
      throw e
    }
    onEventFor(id)?.({ type: "drafted", draft: stored })
    return messageId
  }

  // One alert poll for one address. A failed read is logged and nothing is sent.
  async function pollOnce(address: string): Promise<void> {
    if (owner === null) return
    let portfolio: Portfolio
    try {
      portfolio = await loadPortfolio(address)
    } catch {
      log("Hyperliquid read failed")
      return
    }
    const groups = groupLegs(portfolio.positions, portfolio.balances, portfolio.markets)
    const { alerts, next } = evaluateAlerts(address, groups, alertState)
    for (const a of alerts) {
      const draft = a.kind === "drift" ? draftHedgeFix(a.group, DEFAULT_POLICY_CONFIG, INITIAL_POLICY_STATE, now()) : null
      if (draft) await postDraft(owner, a.text, draft)
      else await api.sendMessage(owner, a.text)
    }
    // Only after every send worked, so a failed send is retried on the next poll.
    alertState = next
  }

  // Test hook for `pnpm bot`: one demo-fixture drift draft to the owner, so Approve and Reject work
  // against this process's in-memory drafts. Labelled as demo data; never read from the exchange.
  async function sendDemoAlert(): Promise<number | undefined> {
    if (owner === null) return
    const group = groupLegs(DEMO_PORTFOLIO.positions, DEMO_PORTFOLIO.balances, DEMO_PORTFOLIO.markets).find((g) => g.underlying === "SOL")
    const draft = group && draftHedgeFix(group, DEFAULT_POLICY_CONFIG, INITIAL_POLICY_STATE, now())
    if (!group || group.drift === null || !draft) throw new Error("Demo SOL fixture no longer yields a draft")
    return await postDraft(owner, `${DATA_SOURCE_LABEL.demo}: SOL hedge drift is ${pct(group.drift)}, over the ${DRIFT_ALERT_PCT}% alert threshold.`, draft, true)
  }

  return { handleUpdate, pollOnce, sendDemoAlert }
}
