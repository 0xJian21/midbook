import { beforeEach, expect, it, vi } from "vitest"

// The route keeps its cache in the module, so each test loads a fresh one.
let handleTokens: typeof import("./tokens-route.ts").handleTokens
beforeEach(async () => {
  vi.resetModules()
  handleTokens = (await import("./tokens-route.ts")).handleTokens
})

const TTL = 5 * 60_000
const GET = { method: "GET" }
const upstream = () => {
  const state = { ok: true }
  const f = vi.fn(async (url: string | URL | Request) => {
    if (!state.ok) return new Response("", { status: 500 })
    const trending = { coins: [{ item: { id: "bitcoin" } }] }
    const markets = [{ id: "bitcoin", symbol: "btc", name: "Bitcoin", current_price: 50000 }]
    return new Response(JSON.stringify(String(url).includes("/search/trending") ? trending : markets))
  })
  return { f, state }
}

it("serves the cache for 5 minutes, then refreshes it", async () => {
  const { f } = upstream()
  let t = 1000
  const opts = { env: {}, fetch: f, now: () => t }
  const first = await handleTokens(GET, opts)
  expect(first).toMatchObject({ status: 200, json: { ok: true, fetchedAt: 1000, tokens: [{ id: "bitcoin", symbol: "BTC" }] } })
  const calls = f.mock.calls.length
  t = 1000 + TTL - 1
  expect(await handleTokens(GET, opts)).toEqual(first)
  expect(f).toHaveBeenCalledTimes(calls)
  t = 1000 + TTL
  expect(await handleTokens(GET, opts)).toMatchObject({ json: { fetchedAt: t } })
})

it("keeps serving the last good list, with its real age, when the refresh fails", async () => {
  const { f, state } = upstream()
  let t = 1000
  const opts = { env: {}, fetch: f, now: () => t }
  await handleTokens(GET, opts)
  state.ok = false
  t = 1000 + TTL
  expect(await handleTokens(GET, opts)).toMatchObject({ status: 200, json: { ok: true, fetchedAt: 1000 } })
})

it("answers 502 when the upstream fails and nothing is cached", async () => {
  const { f, state } = upstream()
  state.ok = false
  expect(await handleTokens(GET, { env: {}, fetch: f })).toMatchObject({ status: 502, json: { ok: false, error: "upstream_failed" } })
})

it("refuses other methods and offline mode without a fetch", async () => {
  const { f } = upstream()
  expect(await handleTokens({ method: "POST" }, { env: {}, fetch: f })).toMatchObject({ status: 405 })
  expect(await handleTokens(GET, { env: {}, fetch: f, offline: true })).toMatchObject({ status: 502 })
  expect(f).not.toHaveBeenCalled()
})
