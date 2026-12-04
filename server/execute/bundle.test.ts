import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { build } from "vite"
import { describe, expect, it, vi } from "vitest"

// The signer key and its env read must never reach the browser bundle. Builds the production
// bundle into a temp dir and greps every file in it.
describe("browser bundle", () => {
  it("has no testnet key name, env read, signer or exchange URL", async () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "midbook-dist-"))
    // Vitest sets NODE_ENV=test; build exactly as `pnpm build` does.
    vi.stubEnv("NODE_ENV", "production")
    try {
      await build({ root: process.cwd(), mode: "production", logLevel: "silent", build: { outDir, emptyOutDir: true } })
    } finally {
      vi.unstubAllEnvs()
    }
    const files = fs.readdirSync(outDir, { recursive: true, encoding: "utf8" }).filter((f) => /\.(js|css|html)$/.test(f))
    const text = files.map((f) => fs.readFileSync(path.join(outDir, f), "utf8")).join("\n")
    expect(files.length).toBeGreaterThan(0)
    // Sanity: this is the bundle with the execute step in it.
    expect(text).toContain("Execute on testnet")
    for (const banned of [
      /HL_TESTNET_/,
      /process\.env/,
      /privateKeyToAccount|signTypedData|demoSigner/,
      /hyperliquid-testnet\.xyz/,
      /HEDERA_|OPENROUTER_API_KEY|TELEGRAM_BOT_TOKEN/,
      /Dev only: state new intents/,
    ]) {
      expect(text).not.toMatch(banned)
    }
    fs.rmSync(outDir, { recursive: true, force: true })
  }, 120_000)
})
