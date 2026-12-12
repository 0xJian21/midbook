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
  const handler = (await import("./vercel.ts")).default
  server = createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  port = (server.address() as AddressInfo).port
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})

function call(method: string, path: string, headers: Record<string, string> = {}, body?: string) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      let b = ""
      res.on("data", (c) => (b += c))
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: b }))
    })
    req.on("error", reject)
    req.end(body)
  })
}

it("reports Hyperliquid execute as not_configured even with a signer key in the env", async () => {
  const { body } = await call("GET", "/api/connectors")
  const hl = (JSON.parse(body).connectors as { id: string; capabilities: { kind: string; status: string }[] }[]).find((c) => c.id === "hyperliquid")
  expect(hl?.capabilities.find((c) => c.kind === "execute")?.status).toBe("not_configured")
})

it("answers POST /api/execute with 503 not_configured even with a signer key in the env", async () => {
  const origin = `http://127.0.0.1:${port}`
  const res = await call("POST", "/api/execute", { host: `127.0.0.1:${port}`, origin, "content-type": "application/json" }, "{}")
  expect(res.status).toBe(503)
  expect(JSON.parse(res.body)).toEqual({ ok: false, error: "not_configured" })
})
