// Single-instance lock: an exclusive pid file. Two getUpdates consumers would fight over updates (HTTP 409).
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs"

export const DEFAULT_LOCK_FILE = "./.midbook-telegram.lock"
export const LOCK_HELD_MESSAGE = "Another Midbook Telegram poller is already running"

export type Lock = { release(): void }

// EPERM means the process exists but belongs to someone else, so it is alive.
function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM"
  }
}

// Throws LOCK_HELD_MESSAGE if a live process holds the lock. A lock whose pid is dead or unreadable is stolen.
export function acquireLock(path: string, pid: number = process.pid, isAlive: (pid: number) => boolean = pidAlive): Lock {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(path, "wx")
      writeSync(fd, String(pid))
      closeSync(fd)
      return {
        release() {
          // Only remove our own lock.
          if (readHolder(path) === pid) unlinkSync(path)
        },
      }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e
    }
    const holder = readHolder(path)
    if (holder !== null && holder !== pid && isAlive(holder)) throw new Error(LOCK_HELD_MESSAGE)
    // Stale. A concurrent stealer can race here; the loser's openSync("wx") above then fails and it retries once.
    try {
      unlinkSync(path)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e
    }
  }
  throw new Error(LOCK_HELD_MESSAGE)
}

function readHolder(path: string): number | null {
  try {
    const text = readFileSync(path, "utf8").trim()
    return /^\d+$/.test(text) ? Number(text) : null
  } catch {
    return null
  }
}
