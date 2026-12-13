// M6 emergency freeze, enforced on the server. One small JSON file next to the M7 ledger, written atomically.
// A missing file means "never frozen": the same fresh-install convention as the ledger (no file, no usage).
// A file that exists but cannot be read, parsed or validated means FROZEN, and stays frozen until a human
// writes a valid state (POST /api/freeze) or fixes the file. Freezing pins the flag in memory first, so a
// failed write can still stop this process; unfreezing only takes effect once the write succeeded.
import fs from "node:fs"
import path from "node:path"

export type FreezeState = { frozen: boolean; updatedAt: string | null }

export type FreezeStore = {
  get(): FreezeState
  // Throws if the state could not be written. A failed freeze is still frozen in this process.
  set(frozen: boolean, now: number): FreezeState
}

function read(file: string): FreezeState {
  let text: string
  try {
    text = fs.readFileSync(file, "utf8")
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { frozen: false, updatedAt: null }
    return { frozen: true, updatedAt: null }
  }
  try {
    const s = JSON.parse(text) as Record<string, unknown>
    if (typeof s.frozen === "boolean" && typeof s.updatedAt === "string" && !Number.isNaN(Date.parse(s.updatedAt))) {
      return { frozen: s.frozen, updatedAt: s.updatedAt }
    }
  } catch {
    // fall through
  }
  return { frozen: true, updatedAt: null }
}

export function createFreezeStore(file: string): FreezeStore {
  let pinned = false
  return {
    get() {
      const s = read(file)
      return pinned ? { ...s, frozen: true } : s
    },
    set(frozen, now) {
      const state = { frozen, updatedAt: new Date(now).toISOString() }
      if (frozen) pinned = true
      fs.mkdirSync(path.dirname(file), { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(state))
      fs.renameSync(tmp, file)
      if (!frozen) pinned = false
      return state
    },
  }
}
