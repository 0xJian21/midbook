import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { loadOffset, saveOffset } from "./offset"

let dir: string
let file: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "midbook-offset-"))
  file = join(dir, "offset")
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe("offset file", () => {
  it("a missing file is 0", () => expect(loadOffset(file)).toBe(0))

  it.each(["", "  \n", "abc", "-5", "1.5", "12abc", "1e3", "99999999999999999999"])("corrupt content %j is 0", (content) => {
    writeFileSync(file, content)
    expect(loadOffset(file)).toBe(0)
  })

  it("round-trips and leaves no temp file behind", () => {
    saveOffset(file, 123456789)
    expect(readFileSync(file, "utf8")).toBe("123456789")
    expect(loadOffset(file)).toBe(123456789)
    saveOffset(file, 0)
    expect(loadOffset(file)).toBe(0)
    expect(readdirSync(dir)).toEqual(["offset"])
  })

  it("tolerates a trailing newline", () => {
    writeFileSync(file, "42\n")
    expect(loadOffset(file)).toBe(42)
  })

  it.each([-1, 1.5, NaN, Infinity, 2 ** 53])("refuses to save %s", (n) => {
    expect(() => saveOffset(file, n)).toThrow()
    expect(readdirSync(dir)).toEqual([])
  })
})
