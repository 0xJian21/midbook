import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { build } from "vite"
import { describe, expect, it, vi } from "vitest"

const FAKE_KEY = `0x${"5eed".repeat(16)}`

// The signer key and its env read must never reach the browser bundle. Builds the production
// bundle into a temp dir and greps every file in it.
describe("browser bundle", () => {
  it("has no testnet key name, env read, signer or exchange URL", async () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "midbook-dist-"))
    // Vitest sets NODE_ENV=test; build exactly as `pnpm build` does.
    vi.stubEnv("NODE_ENV", "production")
    // A fake key value in the build's env must not reach the bundle either.
    vi.stubEnv("HL_TESTNET_AGENT_KEY", FAKE_KEY)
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
    // The order size control ships in production too, so a deploy with the signer can state a small intent.
    expect(text).toContain("Testnet order size (USD, optional)")
    expect(text).not.toContain(FAKE_KEY.slice(2))
    for (const banned of [
      /HL_TESTNET_/,
      /process\.env/,
      /privateKeyToAccount|signTypedData|demoSigner/,
      /hyperliquid-testnet\.xyz/,
      /HEDERA_|OPENROUTER_API_KEY|TELEGRAM_BOT_TOKEN/,
    ]) {
      expect(text).not.toMatch(banned)
    }
    fs.rmSync(outDir, { recursive: true, force: true })
  }, 120_000)
})
