// Single-instance lock held by this Node process. Two getUpdates consumers would fight over updates (HTTP 409).
// The pid file keeps its fd open for the life of the process, and an exclusive Unix socket at `${path}.sock`
// is the actual lock: bind() is atomic, and the kernel drops it when the process dies.
import { accessSync, constants, closeSync, existsSync, ftruncateSync, openSync, statSync, unlinkSync, writeSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import net from "node:net"

export const LOCK_HELD_MESSAGE = "Another Midbook Telegram poller is already running"
const LOG_DIR = "/workspace/midbook-bot-logs"

// Absolute, never cwd-relative, so two starters with different cwd or env still collide.
export function defaultLockFile(): string {
  try {
    accessSync(LOG_DIR, constants.W_OK)
    return join(LOG_DIR, "poller.lock")
  } catch {
    return join(homedir(), ".midbook-telegram.lock")
  }
}

export type Lock = {
  // True while this process still owns the socket (it has not been removed or replaced).
  held(): boolean
  release(): void
}

function listen(server: net.Server, sockPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen({ path: sockPath, exclusive: true }, () => {
      server.off("error", reject)
      resolve()
    })
  })
}

// A live holder accepts connections; a leftover socket file with no process behind it refuses.
function holderAlive(sockPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const c = net.connect(sockPath)
    c.once("connect", () => (c.destroy(), resolve(true)))
    c.once("error", () => resolve(false))
  })
}

// Throws LOCK_HELD_MESSAGE if a live process holds the lock. A stale socket with no holder is stolen.
export async function acquireLock(path: string, pid: number = process.pid): Promise<Lock> {
  const sockPath = `${path}.sock`
  const server = net.createServer((c) => c.destroy())
  for (let attempt = 0; ; attempt++) {
    try {
      await listen(server, sockPath)
      break
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EADDRINUSE") throw e
      if (attempt > 0 || (await holderAlive(sockPath))) throw new Error(LOCK_HELD_MESSAGE)
      unlinkSync(sockPath)
    }
  }
  // Keep this fd open on purpose: the pid file belongs to the process until it exits.
  const fd = openSync(path, "a+")
  ftruncateSync(fd, 0)
  writeSync(fd, String(pid), 0)
  const ino = statSync(sockPath).ino
  let released = false
  return {
    held() {
      if (released || !server.listening) return false
      try {
        return statSync(sockPath).ino === ino
      } catch {
        return false
      }
    },
    release() {
      if (released) return
      const own = existsSync(sockPath) && statSync(sockPath).ino === ino
      released = true
      if (!own) {
        // close() would unlink the path, which now belongs to someone else.
        server.unref()
        return
      }
      server.close() // unlinks the socket path itself
      closeSync(fd)
      try {
        unlinkSync(path)
      } catch {
        // pid file already gone
      }
    },
  }
}
