import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { build } from "vite"
import { describe, expect, it, vi } from "vitest"

const FAKE_KEY = `0x${"5eed".repeat(16)}`

type Manifest = Record<string, { file: string; css?: string[]; imports?: string[]; dynamicImports?: string[]; isEntry?: boolean }>

// The chunks the app can load without ever loading the Privy bridge: walk from the entry through static and dynamic
// imports, never into src/PrivyBridge.tsx.
function ownChunks(outDir: string): Set<string> {
  const m = JSON.parse(fs.readFileSync(path.join(outDir, ".vite", "manifest.json"), "utf8")) as Manifest
  const seen = new Set<string>()
  const files = new Set<string>()
  const walk = (key: string) => {
    if (seen.has(key) || key === "src/PrivyBridge.tsx" || !m[key]) return
    seen.add(key)
    files.add(m[key].file)
    for (const k of [...(m[key].imports ?? []), ...(m[key].dynamicImports ?? [])]) walk(k)
  }
  for (const [k, v] of Object.entries(m)) if (v.isEntry) walk(k)
  return files
}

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
      await build({ root: process.cwd(), mode: "production", logLevel: "silent", build: { outDir, emptyOutDir: true, manifest: true } })
    } finally {
      vi.unstubAllEnvs()
    }
    const files = fs.readdirSync(outDir, { recursive: true, encoding: "utf8" }).filter((f) => /\.(js|css|html)$/.test(f))
    const text = files.map((f) => fs.readFileSync(path.join(outDir, f), "utf8")).join("\n")
    expect(files.length).toBeGreaterThan(0)
    // Sanity: this is the bundle with the execute step in it.
    expect(text).toContain("Execute on testnet")
    // The order size control ships in production too, so a deploy with the signer can state a small intent.
    expect(text).toContain("Testnet order size (USD)")
    expect(text).not.toContain(FAKE_KEY.slice(2))
    for (const banned of [
      /HL_TESTNET_/,
      /process\.env/,
      /privateKeyToAccount|demoSigner/,
      /hyperliquid-testnet\.xyz/,
      /HEDERA_|OPENROUTER_API_KEY|TELEGRAM_BOT_TOKEN/,
    ]) {
      expect(text).not.toMatch(banned)
    }
    // Privy's login SDK (loaded only through src/PrivyBridge.tsx, only when PRIVY_APP_ID is set) names wallet RPC
    // methods such as eth_signTypedData. Every chunk reachable without it must still have no signing call at all.
    const own = ownChunks(outDir)
    expect(own.size).toBeGreaterThan(3)
    for (const f of own) expect(fs.readFileSync(path.join(outDir, f), "utf8"), f).not.toMatch(/signTypedData/)
    fs.rmSync(outDir, { recursive: true, force: true })
  }, 120_000)
})
