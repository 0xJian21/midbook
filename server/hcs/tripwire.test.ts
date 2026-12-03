import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src")

function listSourceFiles(dir: string): [string, string][] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f): [string, string] => [f, path.join(dir, f)])
}

const files = listSourceFiles(srcDir)

// Tripwire: the browser bundle must never reach the SDK, server code, scripts or the key.
// The patterns live here, outside src/, so they cannot trip themselves.
function violations(text: string): string[] {
  const found: string[] = []
  if (/@hashgraph\//.test(text)) found.push("@hashgraph")
  if (/(from\s+|import\(\s*)["'][^"']*\b(server|scripts)\//.test(text)) found.push("server import")
  if (/HEDERA_PRIVATE_KEY/.test(text)) found.push("HEDERA_PRIVATE_KEY")
  if (/import\.meta\.env[^\n]*HEDERA/i.test(text)) found.push("HEDERA env")
  if (/VITE_HEDERA/.test(text)) found.push("VITE_HEDERA")
  return found
}

describe("violations()", () => {
  const bad: Record<string, string> = {
    "bare side-effect import of server code": `import "../../server/hcs/sdk-client.ts"`,
    "import.meta.glob of server code": `export const m = import.meta.glob("../../server/hcs/*.ts")`,
    "destructured import.meta.env read of HEDERA_*": `const { HEDERA_ACCOUNT_ID } = import.meta.env`,
    "aliased import.meta.env read of HEDERA_*": `const { env } = import.meta\nexport const a = env.HEDERA_ACCOUNT_ID`,
    "SDK import": `import { Client } from "@hashgraph/sdk"`,
    "named-from import of server code": `import { x } from "../server/hcs/config"`,
  }
  it.each(Object.entries(bad))("flags %s", (_name, text) => {
    expect(violations(text)).not.toEqual([])
  })
  it("passes clean code", () => {
    expect(violations(`import { x } from "./y"\nexport const z = import.meta.env.VITE_FOO`)).toEqual([])
  })
})

describe("listSourceFiles()", () => {
  it("includes .js, .jsx, .mjs and .css files", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tripwire-"))
    const names = ["a.js", "b.jsx", "c.mjs", "d.css", "e.ts"]
    for (const n of names) writeFileSync(path.join(dir, n), "")
    try {
      expect(listSourceFiles(dir).map(([f]) => f).sort()).toEqual(names)
    } finally {
      rmSync(dir, { recursive: true })
    }
  })
})

describe("src/ stays free of Hedera secrets and server code", () => {
  it("scans files", () => {
    expect(files.length).toBeGreaterThan(5)
  })
  it.each(files)("%s", (_name, file) => {
    expect(violations(readFileSync(file, "utf8"))).toEqual([])
  })
})
