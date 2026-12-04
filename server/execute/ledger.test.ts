import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { LedgerUnreadable, createLedger } from "./ledger.ts"

const NOW = Date.parse("2026-12-05T23:59:00.000Z")
const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "m7-ledger-")), ".midbook", "m7-daily.json")

describe("ledger", () => {
  it("enforces $500 per order on the worst-case notional, in the execute module itself", () => {
    const l = createLedger(tmpFile())
    expect(l.reserve("SOL-1", 500.01, NOW)).toBe("over_order_cap")
    expect(l.reserve("SOL-1", 0, NOW)).toBe("over_order_cap")
    expect(l.reserve("SOL-1", 500, NOW)).toBeNull()
  })

  it("enforces $2,000 per UTC day and persists it and every executed id", () => {
    const file = tmpFile()
    const l = createLedger(file)
    for (const i of [1, 2, 3, 4]) expect(l.reserve(`SOL-${i}`, 499, NOW)).toBeNull()
    expect(l.reserve("SOL-5", 5, NOW)).toBe("over_day_cap")
    const restarted = createLedger(file)
    expect(restarted.usedToday(NOW)).toBe(1996)
    expect(restarted.reserve("SOL-1", 1, NOW + 120_000)).toBe("duplicate")
    expect(restarted.reserve("SOL-5", 5, NOW + 120_000)).toBeNull()
    expect(restarted.usedToday(NOW + 120_000)).toBe(5)
  })

  it("release undoes one reservation", () => {
    const l = createLedger(tmpFile())
    l.reserve("SOL-1", 100, NOW)
    l.release("SOL-1", 100, NOW)
    expect(l.executed("SOL-1")).toBe(false)
    expect(l.usedToday(NOW)).toBe(0)
  })

  it("fails closed on a corrupt or tampered file", () => {
    const file = tmpFile()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    for (const text of ["{", "null", '{"day":"2026-12-05","usedUsd":-5,"executed":[]}', '{"day":"2026-12-05","usedUsd":1,"executed":[1]}']) {
      fs.writeFileSync(file, text)
      expect(() => createLedger(file).usedToday(NOW)).toThrow(LedgerUnreadable)
    }
  })

  it("a failed write throws before anything is reserved, so nothing is signed (#40 item 5)", () => {
    const file = tmpFile()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    // The temp file name is taken by a directory, so the write fails.
    fs.mkdirSync(`${file}.${process.pid}.tmp`)
    const l = createLedger(file)
    expect(() => l.reserve("SOL-1", 100, NOW)).toThrow()
    expect(fs.existsSync(file)).toBe(false)
    expect(l.executed("SOL-1")).toBe(false)
  })

  it("ignores a .tmp file left by a crashed process (#40 item 5)", () => {
    const file = tmpFile()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(`${file}.99999.tmp`, "{")
    const l = createLedger(file)
    expect(l.reserve("SOL-1", 100, NOW)).toBeNull()
    expect(createLedger(file).usedToday(NOW)).toBe(100)
  })

  it("a release after the UTC day rolled over frees the intent and leaves the new day at zero (#40 item 5)", () => {
    const file = tmpFile()
    const l = createLedger(file)
    l.reserve("SOL-1", 100, NOW)
    const nextDay = NOW + 120_000
    l.release("SOL-1", 100, nextDay)
    expect(l.executed("SOL-1")).toBe(false)
    expect(l.usedToday(nextDay)).toBe(0)
    expect(l.reserve("SOL-1", 500, nextDay)).toBeNull()
    expect(l.usedToday(nextDay)).toBe(500)
  })
})
