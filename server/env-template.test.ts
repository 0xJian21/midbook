import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const ENV_NAME = /\b(?:env|process\.env)\.((?:MIDBOOK|HEDERA|TELEGRAM|HL|OPENROUTER)_[A-Z_]+)/g

// Every env name read by non-test code under server/ must be in the production env template.
describe("deploy/midbook.env.example", () => {
  it("lists every env name the server and the bot read", () => {
    const template = new Set(
      [...readFileSync("deploy/midbook.env.example", "utf8").matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]),
    )
    const read = new Set<string>()
    for (const f of readdirSync("server", { recursive: true, encoding: "utf8" })) {
      if (!f.endsWith(".ts") || f.endsWith(".test.ts")) continue
      for (const m of readFileSync(`server/${f}`, "utf8").matchAll(ENV_NAME)) read.add(m[1])
    }
    expect(read.size).toBeGreaterThan(10)
    expect([...read].filter((n) => !template.has(n))).toEqual([])
  })
})
