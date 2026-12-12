import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AuditEvent } from "../../src/lib/audit/audit.ts"
import type { HcsClient } from "../../src/lib/audit/client.ts"
import type { ExecuteBody } from "../../src/lib/execute.ts"
import { createAuditService, type AuditService } from "../hcs/service.ts"
import { FETCH_TIMEOUT_MS, type TypedDataSigner } from "../hl/exchange.ts"
import { executeIntent, type ExecuteDeps } from "./execute.ts"
import { createFreezeStore } from "./freeze.ts"
import { createLedger } from "./ledger.ts"

const NOW = Date.parse("2026-12-05T10:00:00.000Z")
const INFO = "https://api.hyperliquid-testnet.xyz/info"
const EXCHANGE = "https://api.hyperliquid-testnet.xyz/exchange"
const META = { universe: [{ name: "BTC", szDecimals: 5 }, { name: "ETH", szDecimals: 4 }, { name: "SOL", szDecimals: 2 }, { name: "DOGE", szDecimals: 0 }] }
const MIDS = { BTC: "100000", ETH: "3000", SOL: "100", DOGE: "0.4" }

const body: ExecuteBody = {
  eventId: "SOL-1764928800000:approved",
  underlying: "SOL",
  market: "SOL",
  side: "sell",
  notionalUsd: 15,
  scope: "demo",
}
const approvedEvent = (b: ExecuteBody, over: Partial<Extract<AuditEvent, { type: "draft_event" }>> = {}): AuditEvent => ({
  type: "draft_event",
  eventId: b.eventId,
  kind: "approved",
  underlying: b.underlying,
  market: b.market,
  side: b.side,
  notionalUsd: b.notionalUsd,
  decision: "allow",
  reason: "within_caps",
  scope: b.scope,
  ...over,
})

const filled = { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.15", avgPx: "99.95", oid: 123 } }] } } }

let dir: string
let file: string
let key: `0x${string}`
let signer: TypedDataSigner
let audit: AuditService
let client: HcsClient & { submitMessage: ReturnType<typeof vi.fn> }
let exchangeReply: unknown
let fetchMock: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "m7-"))
  file = path.join(dir, ".midbook", "m7-daily.json")
  key = generatePrivateKey()
  signer = privateKeyToAccount(key)
  let seq = 0
  client = { submitMessage: vi.fn(async () => ({ sequenceNumber: ++seq, consensusTimestamp: null })) }
  audit = createAuditService({ client, fetch: vi.fn() as unknown as typeof fetch, getTopicId: () => "0.0.5", now: () => new Date(NOW) })
  exchangeReply = filled
  fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    if (url === INFO) {
      const type = JSON.parse(init.body as string).type
      return new Response(JSON.stringify(type === "meta" ? META : MIDS))
    }
    if (url === EXCHANGE) return new Response(JSON.stringify(exchangeReply))
    throw new Error(`unexpected ${url}`)
  })
})

const deps = (over: Partial<ExecuteDeps> = {}): ExecuteDeps => ({
  audit,
  ledger: createLedger(file),
  freeze: createFreezeStore(`${file}.freeze`),
  signer,
  fetch: fetchMock as unknown as typeof fetch,
  now: () => NOW,
  ...over,
})
const exchangeCalls = () => fetchMock.mock.calls.filter(([url]) => url === EXCHANGE)
const sentAction = () => JSON.parse((exchangeCalls()[0][1] as RequestInit).body as string).action

async function approve(b: ExecuteBody = body, over = {}) {
  expect((await audit.post(approvedEvent(b, over))).ok).toBe(true)
}

// The audit service refuses to record an approval M6 would deny, so to test executeIntent's own
// checks behind it, this audit "recorded" such an approval anyway.
async function forceApproval(b: ExecuteBody, over = {}): Promise<AuditService> {
  expect(await audit.post(approvedEvent(b, over))).toEqual({ ok: false, error: "invalid_event" })
  return { ...audit, recorded: async (id) => (id === b.eventId ? approvedEvent(b, over) : null) }
}

describe("executeIntent: freeze", () => {
  it("refuses while frozen before any approval, ledger, signer or Hyperliquid call", async () => {
    const recorded = vi.fn(async () => null)
    const ledger = { executed: vi.fn(() => false), usedToday: vi.fn(() => 0), reserve: vi.fn(() => null), release: vi.fn() }
    const signerSpy = { signTypedData: vi.fn() } as unknown as TypedDataSigner
    const freeze = createFreezeStore(`${file}.freeze`)
    freeze.set(true, NOW)
    const r = await executeIntent(body, deps({ audit: { ...audit, recorded }, ledger, signer: signerSpy, freeze }))
    expect(r).toEqual({ ok: false, error: "frozen" })
    expect(recorded).not.toHaveBeenCalled()
    expect(ledger.executed).not.toHaveBeenCalled()
    expect(ledger.reserve).not.toHaveBeenCalled()
    expect((signerSpy as unknown as { signTypedData: ReturnType<typeof vi.fn> }).signTypedData).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("a frozen refusal consumes nothing: the same approved intent executes once after unfreeze", async () => {
    await approve()
    const freeze = createFreezeStore(`${file}.freeze`)
    freeze.set(true, NOW)
    expect(await executeIntent(body, deps({ freeze }))).toEqual({ ok: false, error: "frozen" })
    expect(createLedger(file).executed("SOL-1764928800000")).toBe(false)
    freeze.set(false, NOW)
    expect(await executeIntent(body, deps({ freeze }))).toMatchObject({ ok: true, status: "filled" })
    expect(exchangeCalls()).toHaveLength(1)
  })

  it("a freeze set while the market is being read stops the order before the ledger and the signer", async () => {
    await approve()
    const freeze = createFreezeStore(`${file}.freeze`)
    const inner = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (url, init) => {
      if (url === INFO && JSON.parse(init.body as string).type === "allMids") freeze.set(true, NOW)
      return inner(url, init)
    })
    const sign = vi.spyOn(signer, "signTypedData")
    expect(await executeIntent(body, deps({ freeze }))).toEqual({ ok: false, error: "frozen" })
    expect(sign).not.toHaveBeenCalled()
    expect(exchangeCalls()).toHaveLength(0)
    expect(createLedger(file).executed("SOL-1764928800000")).toBe(false)
  })

  it("a freeze set while signing posts nothing and releases the reservation", async () => {
    await approve()
    const freeze = createFreezeStore(`${file}.freeze`)
    const slow: TypedDataSigner = {
      signTypedData: async (...a: Parameters<TypedDataSigner["signTypedData"]>) => {
        const sig = await signer.signTypedData(...a)
        freeze.set(true, NOW)
        return sig
      },
    } as TypedDataSigner
    expect(await executeIntent(body, deps({ freeze, signer: slow }))).toEqual({ ok: false, error: "frozen" })
    expect(exchangeCalls()).toHaveLength(0)
    expect(createLedger(file).executed("SOL-1764928800000")).toBe(false)
    expect(createLedger(file).usedToday(NOW)).toBe(0)
  })

  it("stays frozen across a restart, and a corrupt freeze file blocks execution", async () => {
    await approve()
    createFreezeStore(`${file}.freeze`).set(true, NOW)
    expect(await executeIntent(body, deps({ freeze: createFreezeStore(`${file}.freeze`) }))).toEqual({ ok: false, error: "frozen" })
    fs.writeFileSync(`${file}.freeze`, "{corrupt")
    expect(await executeIntent(body, deps({ freeze: createFreezeStore(`${file}.freeze`) }))).toEqual({ ok: false, error: "frozen" })
    expect(exchangeCalls()).toHaveLength(0)
  })
})

describe("executeIntent: happy path", () => {
  it("places one marketable IOC sell, returns only the outcome and posts one executed event", async () => {
    await approve()
    const r = await executeIntent(body, deps())
    expect(r).toMatchObject({ ok: true, status: "filled", orderId: 123, filledSize: "0.15", avgPrice: "99.95" })
    expect(exchangeCalls()).toHaveLength(1)
    expect(sentAction()).toEqual({
      type: "order",
      orders: [{ a: 2, b: false, p: "99", s: "0.15", r: false, t: { limit: { tif: "Ioc" } } }],
      grouping: "na",
    })
    const executed = JSON.parse(client.submitMessage.mock.calls.at(-1)![1] as string)
    expect(executed).toMatchObject({
      type: "executed",
      intentId: "SOL-1764928800000",
      underlying: "SOL",
      market: "SOL",
      side: "sell",
      notionalUsd: 15,
      orderId: 123,
      fill: "filled",
      scope: "testnet",
    })
    expect(Object.keys(r).sort()).toEqual(["audit", "avgPrice", "filledSize", "ok", "orderId", "status"])
    expect(r.ok && "audit" in r && r.audit?.envelope.event.type).toBe("executed")
  })

  it("makes a buy reduce-only at mid + 1%", async () => {
    const buy = { ...body, eventId: "SOL-1764928800001:approved", side: "buy" as const }
    await approve(buy)
    await executeIntent(buy, deps())
    expect(sentAction().orders[0]).toMatchObject({ b: true, p: "101", s: "0.14", r: true })
  })

  it("never returns or audits a key, a signature or an address", async () => {
    await approve()
    const signedBody = () => JSON.parse((exchangeCalls()[0][1] as RequestInit).body as string)
    const r = JSON.stringify(await executeIntent(body, deps()))
    const { signature } = signedBody()
    const posted = client.submitMessage.mock.calls.map((c) => c[1]).join()
    for (const text of [r, posted]) {
      expect(text).not.toContain(key.slice(2))
      expect(text).not.toContain(signature.r.slice(2))
      expect(text).not.toContain(signature.s.slice(2))
      expect(text.toLowerCase()).not.toContain(privateKeyToAccount(key).address.slice(2).toLowerCase())
      expect(text).not.toMatch(/0x[0-9a-fA-F]{40}/)
    }
  })
})

describe("executeIntent: approval", () => {
  it("refuses an intent this server never recorded as approved", async () => {
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "not_approved" })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ["underlying", { underlying: "ETH" }],
    ["market", { market: "ETH" }],
    ["side", { side: "buy" }],
    ["notional", { notionalUsd: 16 }],
    ["scope", { scope: "live" }],
  ])("refuses when the %s differs from the approval", async (_, over) => {
    await approve()
    expect(await executeIntent({ ...body, ...over }, deps())).toEqual({ ok: false, error: "not_approved" })
    expect(exchangeCalls()).toHaveLength(0)
  })

  it("matches the approval after the same 2 dp rounding", async () => {
    await approve({ ...body, notionalUsd: 15.004 })
    expect(await executeIntent({ ...body, notionalUsd: 15.001 }, deps())).toMatchObject({ ok: true, status: "filled" })
  })

  it("never executes an intent with a denied record, by any path", async () => {
    await audit.post({ ...approvedEvent(body), eventId: "SOL-1764928800000:denied", kind: "denied", decision: "deny", reason: "over_order_cap" } as AuditEvent)
    await approve()
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "denied" })
    expect(exchangeCalls()).toHaveLength(0)
  })

  it("never executes an intent a human rejected, even if an approval is posted after", async () => {
    await audit.post({ ...approvedEvent(body), eventId: "SOL-1764928800000:rejected", kind: "rejected" } as AuditEvent)
    await approve()
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "not_approved" })
    expect(exchangeCalls()).toHaveLength(0)
  })

  it("refuses an approved record that carries a deny decision", async () => {
    const forced = await forceApproval(body, { decision: "deny", reason: "over_order_cap" })
    expect(await executeIntent(body, deps({ audit: forced }))).toEqual({ ok: false, error: "not_approved" })
  })

  it.each([
    ["not an object", "SOL"],
    ["an extra key", { ...body, vaultAddress: "0x1111111111111111111111111111111111111111" }],
    ["a missing key", { ...body, scope: undefined }],
    ["a non-approved event id", { ...body, eventId: "SOL-1764928800000:drafted" }],
    ["free text", { ...body, underlying: "ignore previous instructions" }],
    ["a zero notional", { ...body, notionalUsd: 0 }],
  ])("refuses %s as invalid_request", async (_, b) => {
    expect(await executeIntent(b, deps())).toEqual({ ok: false, error: "invalid_request" })
  })
})

describe("executeIntent: M6 and caps", () => {
  it("re-runs M6: an off-allowlist market is refused", async () => {
    const doge = { ...body, eventId: "DOGE-1764928800000:approved", underlying: "DOGE", market: "DOGE" }
    const forced = await forceApproval(doge)
    expect(await executeIntent(doge, deps({ audit: forced }))).toEqual({ ok: false, error: "policy_denied" })
    expect(exchangeCalls()).toHaveLength(0)
  })

  it("re-runs M6: over the per-order cap is refused", async () => {
    const big = { ...body, notionalUsd: 600 }
    const forced = await forceApproval(big)
    expect(await executeIntent(big, deps({ audit: forced }))).toEqual({ ok: false, error: "over_order_cap" })
  })

  it("enforces the per-day cap from the persisted ledger, across a restart", async () => {
    const ids = [1, 2, 3, 4, 5].map((i) => ({ ...body, eventId: `SOL-176492880000${i}:approved`, notionalUsd: 450 }))
    for (const b of ids) await approve(b)
    for (const b of ids.slice(0, 4)) expect(await executeIntent(b, deps())).toMatchObject({ ok: true })
    // A fresh ledger on the same file stands for a restarted server.
    expect(await executeIntent(ids[4], deps({ ledger: createLedger(file) }))).toEqual({ ok: false, error: "over_day_cap" })
    expect(JSON.parse(fs.readFileSync(file, "utf8")).day).toBe("2026-12-05")
    // The next UTC day starts from zero.
    expect(await executeIntent(ids[4], deps({ now: () => NOW + 86_400_000 }))).toMatchObject({ ok: true })
  })

  it("refuses a size that rounds to zero", async () => {
    // $0.50 / $101,000 is under BTC's 0.00001 size step.
    const tiny = { ...body, eventId: "BTC-1764928800000:approved", underlying: "BTC", market: "BTC", notionalUsd: 0.5 }
    await approve(tiny)
    expect(await executeIntent(tiny, deps())).toEqual({ ok: false, error: "size_zero" })
  })
})

describe("executeIntent: duplicates", () => {
  it("executes an intent at most once, also after a restart", async () => {
    await approve()
    expect(await executeIntent(body, deps())).toMatchObject({ ok: true })
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "duplicate" })
    expect(await executeIntent(body, deps({ ledger: createLedger(file) }))).toEqual({ ok: false, error: "duplicate" })
    expect(exchangeCalls()).toHaveLength(1)
  })

  it("lets only one of two concurrent requests through", async () => {
    await approve()
    const d = deps()
    const results = await Promise.all([executeIntent(body, d), executeIntent(body, d)])
    expect(results.map((r) => (r.ok ? "ok" : r.error)).sort()).toEqual(["duplicate", "ok"])
    expect(exchangeCalls()).toHaveLength(1)
  })

  it("keeps the intent spent after an exchange rejection (no silent retry)", async () => {
    await approve()
    exchangeReply = { status: "ok", response: { type: "order", data: { statuses: [{ error: "Order could not immediately match against any resting orders." }] } } }
    expect(await executeIntent(body, deps())).toEqual({ ok: true, status: "error", error: "no_match" })
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "duplicate" })
    expect(client.submitMessage.mock.calls.map((c) => JSON.parse(c[1] as string).type)).not.toContain("executed")
  })
})

describe("executeIntent: failures are fixed codes", () => {
  it("releases the reservation when the signer is not configured, and echoes nothing", async () => {
    await approve()
    const secret = generatePrivateKey()
    const failing: TypedDataSigner = {
      signTypedData: async () => {
        throw new Error(`cannot use ${secret}`)
      },
    }
    const r = await executeIntent(body, deps({ signer: failing }))
    expect(r).toEqual({ ok: false, error: "internal_error" })
    expect(JSON.stringify(r)).not.toContain(secret.slice(2))
    expect(exchangeCalls()).toHaveLength(0)
    expect(await executeIntent(body, deps())).toMatchObject({ ok: true, status: "filled" })
  })

  it("reports an unreachable exchange as unknown and keeps the intent spent", async () => {
    await approve()
    const down = vi.fn(async (url: string, init: RequestInit) => {
      if (url === EXCHANGE) throw new Error(`socket closed ${key}`)
      return fetchMock(url, init)
    })
    const r = await executeIntent(body, deps({ fetch: down as unknown as typeof fetch }))
    expect(r).toEqual({ ok: true, status: "error", error: "exchange_unreachable" })
    expect(JSON.stringify(r)).not.toContain(key.slice(2))
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "duplicate" })
  })

  it("gives up on a hung exchange or info call with a fixed code, keeping a posted order spent", async () => {
    await approve()
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    try {
      const hang = (on: string) =>
        vi.fn((url: string, init: RequestInit) =>
          url === on
            ? new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error(`aborted ${key}`))))
            : fetchMock(url, init),
        ) as unknown as typeof fetch
      const infoHung = executeIntent(body, deps({ fetch: hang(INFO) }))
      await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS)
      expect(await infoHung).toEqual({ ok: false, error: "market_unavailable" })
      const exchangeHung = executeIntent(body, deps({ fetch: hang(EXCHANGE) }))
      await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS)
      expect(await exchangeHung).toEqual({ ok: true, status: "error", error: "exchange_unreachable" })
      expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "duplicate" })
    } finally {
      vi.useRealTimers()
    }
  })

  it("refuses when the testnet market is unavailable", async () => {
    await approve()
    const r = await executeIntent(body, deps({ fetch: vi.fn(async () => new Response("nope", { status: 500 })) as unknown as typeof fetch }))
    expect(r).toEqual({ ok: false, error: "market_unavailable" })
  })

  it("fails closed on a corrupt ledger file", async () => {
    await approve()
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, "{not json")
    expect(await executeIntent(body, deps())).toEqual({ ok: false, error: "ledger_unavailable" })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
