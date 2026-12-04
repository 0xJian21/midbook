import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { acquireLock, LOCK_HELD_MESSAGE } from "./lock"

let dir: string
let file: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "midbook-lock-"))
  file = join(dir, "lock")
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("acquireLock", () => {
  it("a second acquire fails while the first is held by a live process", () => {
    acquireLock(file, 1000, () => true)
    expect(() => acquireLock(file, 2000, () => true)).toThrow(LOCK_HELD_MESSAGE)
    expect(readFileSync(file, "utf8")).toBe("1000")
  })

  it("release then acquire works", () => {
    const lock = acquireLock(file, 1000, () => true)
    lock.release()
    expect(existsSync(file)).toBe(false)
    expect(() => acquireLock(file, 2000, () => true)).not.toThrow()
    expect(readFileSync(file, "utf8")).toBe("2000")
  })

  it("steals a stale lock from a dead pid", () => {
    writeFileSync(file, "1000")
    acquireLock(file, 2000, (pid) => pid !== 1000)
    expect(readFileSync(file, "utf8")).toBe("2000")
  })

  it("steals an unreadable lock", () => {
    writeFileSync(file, "garbage")
    acquireLock(file, 2000, () => true)
    expect(readFileSync(file, "utf8")).toBe("2000")
  })

  it("a stale holder's release does not remove a lock someone else now owns", () => {
    const old = acquireLock(file, 1000, () => true)
    writeFileSync(file, "2000")
    old.release()
    expect(readFileSync(file, "utf8")).toBe("2000")
  })

  it("with the real liveness check: this process holds it, a dead pid does not", () => {
    acquireLock(file, process.pid)
    expect(() => acquireLock(file, process.pid + 1)).toThrow(LOCK_HELD_MESSAGE)
    rmSync(file)
    writeFileSync(file, "2147483646")
    expect(() => acquireLock(file, process.pid)).not.toThrow()
  })
})
