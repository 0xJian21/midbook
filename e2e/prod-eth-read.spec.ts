import { type Server } from "node:http"
import path from "node:path"
import { expect, test } from "@playwright/test"
import { UNIVERSAL_RESOLVER, encodeReverse } from "../server/ens/ens.ts"
import { QUOTER_V2 } from "../server/quote/quote.ts"
import { createProdServer } from "../server/prod-server.ts"

// /api/quote and /api/ens on the production server, through their real guards, with the Ethereum RPC mocked:
// nothing here reaches the network. Needs `pnpm build` first (as CI does).
const ADDR = "0xd8da6bf26964af9d7eed9e03e53415d37aa96045"
const w = (n: number | bigint) => BigInt(n).toString(16).padStart(64, "0")
const tail = (b: Buffer) => w(b.length) + b.toString("hex").padEnd(Math.ceil(b.length / 32) * 64, "0")
// reverse() returns (string, address, address); resolve(addr) returns (bytes, address) wrapping one address word.
const reverseReply = (name: string) => "0x" + w(96) + w(0) + w(0) + tail(Buffer.from(name))
const addrReply = (a: string) => "0x" + w(64) + w(0) + tail(Buffer.from(w(BigInt(a)), "hex"))

let server: Server
let base: string
let calls: string[] = []

const eth = (async (_url: unknown, init?: RequestInit) => {
  const { to, data } = JSON.parse(String(init?.body)).params[0] as { to: string; data: string }
  calls.push(to)
  // The ENS text(avatar) lookup reverts: no avatar.
  const result =
    to === QUOTER_V2 ? "0x" + w(4_676_173_701n) + w(0).repeat(3)
    : to === UNIVERSAL_RESOLVER && data.includes("59d1d43c") ? undefined
    : to === UNIVERSAL_RESOLVER && data.slice(0, 10) === encodeReverse(ADDR).slice(0, 10) ? reverseReply("alice.eth")
    : to === UNIVERSAL_RESOLVER ? addrReply(ADDR)
    : undefined
  const body = result ? { result } : { error: { code: 3, message: "execution reverted" } }
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }))
}) as typeof fetch

test.beforeAll(async () => {
  server = createProdServer({ distDir: path.resolve("dist"), env: {}, fetch: eth })
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

test.afterAll(() => new Promise<void>((r) => server.close(() => r())))
test.beforeEach(() => {
  calls = []
})

test("the real intent card shows the Uniswap quote from the production /api/quote", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${base}/app/portfolio?demo=1&tab=positions`)
  await page.getByTestId("draft-btn-ETH").click()
  await expect(page.getByTestId("draft-quote-text-ETH")).toContainText("Selling 3 ETH spot is about $4,676.17")
  await expect(page.getByTestId("draft-quote-meta-ETH")).toContainText("Uniswap v3 QuoterV2")
  expect(calls).toContain(QUOTER_V2)
})

test("a same-origin page gets the forward-checked ENS name from the production /api/ens", async ({ page }) => {
  await page.goto(`${base}/`)
  const reply = await page.evaluate(async (a) => (await fetch(`/api/ens?address=${a}`)).json(), ADDR)
  expect(reply).toEqual({ ok: true, name: "alice.eth", avatar: null })
  expect(calls.every((to) => to === UNIVERSAL_RESOLVER)).toBe(true)
})

test("a foreign origin or a bare request is refused before any RPC call", async () => {
  for (const url of [`${base}/api/quote?underlying=ETH&amount=3`, `${base}/api/ens?address=${ADDR}`]) {
    expect((await fetch(url, { headers: { Origin: "http://evil.example" } })).status).toBe(403)
    expect((await fetch(url)).status).toBe(403)
  }
  expect(calls).toEqual([])
})
