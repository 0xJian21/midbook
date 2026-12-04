import { existsSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { acquireLock, LOCK_HELD_MESSAGE, type Lock } from "./lock"

let dir: string
let file: string
let held: Lock[]
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "midbook-lock-"))
  file = join(dir, "lock")
  held = []
})
afterEach(() => {
  for (const l of held) l.release()
  rmSync(dir, { recursive: true, force: true })
})
const take = async (pid?: number) => {
  const l = await acquireLock(file, pid)
  held.push(l)
  return l
}

describe("acquireLock", () => {
  it("a second acquire refuses while the first is held", async () => {
    await take(1000)
    await expect(acquireLock(file, 2000)).rejects.toThrow(LOCK_HELD_MESSAGE)
    expect(readFileSync(file, "utf8")).toBe("1000")
  })

  it("release then acquire works", async () => {
    const lock = await take(1000)
    lock.release()
    expect(existsSync(file)).toBe(false)
    expect(existsSync(`${file}.sock`)).toBe(false)
    await take(2000)
    expect(readFileSync(file, "utf8")).toBe("2000")
  })

  it("steals a stale socket and pid file with no live holder", async () => {
    writeFileSync(file, "1000")
    writeFileSync(`${file}.sock`, "")
    await take(2000)
    expect(readFileSync(file, "utf8")).toBe("2000")
  })

  it("held() is true while owned, false after release or when the socket is replaced", async () => {
    const a = await take()
    expect(a.held()).toBe(true)
    unlinkSync(`${file}.sock`)
    expect(a.held()).toBe(false)
    const b = await take()
    expect(b.held()).toBe(true)
    b.release()
    expect(b.held()).toBe(false)
  })

  it("a stale holder's release does not remove a lock someone else now owns", async () => {
    const old = await take(1000)
    unlinkSync(`${file}.sock`)
    const fresh = await take(2000)
    old.release()
    expect(fresh.held()).toBe(true)
    expect(readFileSync(file, "utf8")).toBe("2000")
  })
})
