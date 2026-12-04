// Cheap source guards: the Telegram token never reaches the browser bundle, and the bot has no
// way to execute anything.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })

const read = (p: string) => readFileSync(p, "utf8")
const src = walk("src").filter((p) => /\.(ts|tsx|css)$/.test(p))
// Source files only: the tests mention the exchange and HL hosts on purpose, to check they are never reached.
const bot = walk("server/telegram").filter((p) => p.endsWith(".ts") && !p.endsWith(".test.ts"))

describe("source guards", () => {
  it("finds the files it guards", () => {
    expect(src.length).toBeGreaterThan(10)
    expect(bot.length).toBeGreaterThan(5)
  })

  it("nothing under src/ mentions TELEGRAM or imports server/", () => {
    for (const p of src) {
      const text = read(p)
      expect(text, p).not.toMatch(/TELEGRAM/)
      expect(text, p).not.toMatch(/from\s+["'][^"']*\bserver\//)
    }
  })

  it("vite config does not define or expose the token", () => {
    expect(read("vite.config.ts")).not.toMatch(/telegram|define\s*:/i)
  })

  it("the bot has no exchange URL, no /exchange path and no signing or Hedera import", () => {
    for (const p of bot) {
      const text = read(p)
      expect(text, p).not.toMatch(/api\.hyperliquid/)
      expect(text, p).not.toMatch(/\/exchange/)
      expect(text, p).not.toMatch(/\bexchange\b.*(fetch|post|url)/i)
      expect(text, p).not.toMatch(/from\s+["'][^"']*(hedera|ethers|viem|wallet|sign|secp|noble|crypto)[^"']*["']/i)
    }
  })

  it("the bot only imports the pure src/lib modules plus its own files", () => {
    const allowed = /^(\.\/|\.\.\/\.\.\/src\/lib\/(draft|explain|hedge|format|demo|hyperliquid|policy\/(config|policy))\.ts$)/
    // explain.ts alone may reach the server explain module (OpenRouter with its reply guard; no keys in code).
    const explainAllowed = /^(\.\/|\.\.\/\.\.\/src\/lib\/(demo|explain)\.ts$|\.\.\/explain\.ts$)/
    const auditAllowed = /^(\.\/|\.\.\/\.\.\/src\/lib\/(draft|audit\/(draftEvents|client))\.ts$|\.\.\/hcs\/(config|sdk-client|service)\.ts$)/
    // run.ts alone may reach the read-only ENS resolver and its shared RPC (eth_call only, no keys).
    const runAllowed = /^(\.\/|\.\.\/\.\.\/src\/lib\/(hyperliquid)\.ts$|\.\.\/(ens\/ens|eth)\.ts$)/
    for (const p of bot) {
      for (const m of read(p).matchAll(/from\s+["']([^"']+)["']/g)) {
        const spec = m[1]
        // auditHook.ts alone may reach the audit mapper and the server-side HCS service (no keys here).
        if (spec.startsWith(".")) expect(spec, `${p}`).toMatch(p.endsWith("auditHook.ts") ? auditAllowed : p.endsWith("run.ts") ? runAllowed : p.endsWith("telegram/explain.ts") ? explainAllowed : allowed)
      }
    }
  })
})
