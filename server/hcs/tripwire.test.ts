import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src")

const files = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.(ts|tsx)$/.test(f))
  .map((f): [string, string] => [f, path.join(srcDir, f)])

// Tripwire: the browser bundle must never reach the SDK, server code, scripts or the key.
// The patterns live here, outside src/, so they cannot trip themselves.
describe("src/ stays free of Hedera secrets and server code", () => {
  it("scans files", () => {
    expect(files.length).toBeGreaterThan(5)
  })
  it.each(files)("%s", (_name, file) => {
    const text = readFileSync(file, "utf8")
    expect(text).not.toMatch(/@hashgraph\//)
    expect(text).not.toMatch(/(from\s+|import\(\s*)["'][^"']*\b(server|scripts)\//)
    expect(text).not.toMatch(/HEDERA_PRIVATE_KEY/)
    expect(text).not.toMatch(/import\.meta\.env[^\n]*HEDERA/i)
    expect(text).not.toMatch(/VITE_HEDERA/)
  })
})
