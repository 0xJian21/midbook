import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createFreezeStore } from "./freeze.ts"

let dir: string
let file: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "freeze-"))
  file = path.join(dir, ".midbook", "m7-freeze.json")
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe("createFreezeStore", () => {
  it("is unfrozen when no file exists (a fresh install, like the ledger)", () => {
    expect(createFreezeStore(file).get()).toEqual({ frozen: false, updatedAt: null })
  })

  it("freezes and unfreezes, and a fresh store on the same file sees it (restart)", () => {
    const s = createFreezeStore(file)
    expect(s.set(true, Date.UTC(2026, 0, 2))).toEqual({ frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" })
    expect(createFreezeStore(file).get()).toEqual({ frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" })
    s.set(false, Date.UTC(2026, 0, 3))
    expect(createFreezeStore(file).get()).toEqual({ frozen: false, updatedAt: "2026-01-03T00:00:00.000Z" })
    expect(fs.readdirSync(path.dirname(file))).toEqual(["m7-freeze.json"])
  })

  it.each([
    ["corrupt JSON", "{nope"],
    ["an empty file", ""],
    ["a non-object", "true"],
    ["a missing flag", '{"updatedAt":"2026-01-02T00:00:00.000Z"}'],
    ["a non-boolean flag", '{"frozen":"false","updatedAt":"2026-01-02T00:00:00.000Z"}'],
    ["a bad timestamp", '{"frozen":false,"updatedAt":"x"}'],
  ])("fails closed on %s", (_, text) => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, text)
    expect(createFreezeStore(file).get()).toEqual({ frozen: true, updatedAt: null })
  })

  it("fails closed on an unreadable file (a directory in its place)", () => {
    fs.mkdirSync(file, { recursive: true })
    expect(createFreezeStore(file).get().frozen).toBe(true)
  })

  it("a valid write repairs a corrupt file", () => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, "garbage")
    const s = createFreezeStore(file)
    s.set(false, 0)
    expect(s.get().frozen).toBe(false)
  })

  it("a freeze that cannot be written still freezes this process, and an unfreeze that cannot be written does not unfreeze", () => {
    const s = createFreezeStore(file)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.mkdirSync(file) // the rename onto a directory fails
    expect(() => s.set(true, 0)).toThrow()
    expect(s.get().frozen).toBe(true)
    expect(() => s.set(false, 0)).toThrow()
    expect(s.get().frozen).toBe(true)
  })
})
