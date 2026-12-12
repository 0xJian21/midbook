import { request, createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { generatePrivateKey } from "viem/accounts"
import { afterAll, beforeAll, expect, it, vi } from "vitest"

let server: Server
let port: number

beforeAll(async () => {
  // A signer key in the env, and no VERCEL from the platform: the entry point must still turn execute off.
  vi.stubEnv("HL_TESTNET_AGENT_KEY", generatePrivateKey())
  vi.stubEnv("VERCEL", undefined)
  vi.stubEnv("MIDBOOK_AUDIT_OFFLINE", "1")
  const handler = (await import("./vercel.ts")).default
  server = createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  port = (server.address() as AddressInfo).port
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})

it("reports Hyperliquid execute as not_configured even with a signer key in the env", async () => {
  const body = await new Promise<string>((resolve, reject) => {
    request({ host: "127.0.0.1", port, path: "/api/connectors" }, (res) => {
      let b = ""
      res.on("data", (c) => (b += c))
      res.on("end", () => resolve(b))
    })
      .on("error", reject)
      .end()
  })
  const hl = (JSON.parse(body).connectors as { id: string; capabilities: { kind: string; status: string }[] }[]).find((c) => c.id === "hyperliquid")
  expect(hl?.capabilities.find((c) => c.kind === "execute")?.status).toBe("not_configured")
})
