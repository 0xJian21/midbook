// M7 execution ledger: the UTC-day worst-case notional used and every intent id ever executed.
// Persisted as JSON (gitignored) so the day cap and the duplicate refusal survive a restart.
// A file that exists but cannot be read fails closed: nothing executes until a human fixes it.
import fs from "node:fs"
import path from "node:path"

export const MAX_ORDER_USD = 500
export const MAX_DAY_USD = 2000

type State = { day: string; usedUsd: number; executed: string[] }

export class LedgerUnreadable extends Error {
  constructor() {
    super("ledger_unavailable")
  }
}

const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10)

function read(file: string): State {
  let text: string
  try {
    text = fs.readFileSync(file, "utf8")
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { day: "", usedUsd: 0, executed: [] }
    throw new LedgerUnreadable()
  }
  try {
    const s = JSON.parse(text) as State
    const ok =
      typeof s.day === "string" &&
      Number.isFinite(s.usedUsd) &&
      s.usedUsd >= 0 &&
      Array.isArray(s.executed) &&
      s.executed.every((x) => typeof x === "string")
    if (ok) return { day: s.day, usedUsd: s.usedUsd, executed: s.executed }
  } catch {
    // fall through
  }
  throw new LedgerUnreadable()
}

export type Ledger = {
  executed(intentId: string): boolean
  usedToday(now: number): number
  // Synchronous check-and-write, so two requests can never both pass. null means reserved.
  reserve(intentId: string, usd: number, now: number): "duplicate" | "over_order_cap" | "over_day_cap" | null
  // Only for an order that never left the server (signing failed).
  release(intentId: string, usd: number, now: number): void
}

export function createLedger(file: string): Ledger {
  const load = () => read(file)
  const save = (s: State) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(s))
    fs.renameSync(tmp, file)
  }
  const used = (s: State, now: number) => (s.day === utcDay(now) ? s.usedUsd : 0)

  return {
    executed: (id) => load().executed.includes(id),
    usedToday: (now) => used(load(), now),
    reserve(id, usd, now) {
      const s = load()
      if (s.executed.includes(id)) return "duplicate"
      const today = used(s, now)
      if (!(usd > 0) || usd > MAX_ORDER_USD) return "over_order_cap"
      if (today + usd > MAX_DAY_USD) return "over_day_cap"
      save({ day: utcDay(now), usedUsd: today + usd, executed: [...s.executed, id] })
      return null
    },
    release(id, usd, now) {
      const s = load()
      const day = utcDay(now)
      save({
        day: s.day,
        usedUsd: s.day === day ? Math.max(0, s.usedUsd - usd) : s.usedUsd,
        executed: s.executed.filter((x) => x !== id),
      })
    },
  }
}
