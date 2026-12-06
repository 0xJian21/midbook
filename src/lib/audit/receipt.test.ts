import { beforeEach, describe, expect, it, vi } from "vitest"
import { parseAuditMessage, serializeAuditEvent, type AuditEvent } from "./audit"
import type { AuditListItem } from "./client"

const storage = new Map<string, string>()
let mod: typeof import("./receipt")
beforeEach(async () => {
  storage.clear()
  vi.stubGlobal("localStorage", { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v) })
  vi.resetModules()
  mod = await import("./receipt")
})

const DRAFT: AuditEvent = {
  type: "draft_event",
  eventId: "ETH-123:approved",
  kind: "approved",
  underlying: "ETH",
  market: "ETH",
  side: "sell",
  notionalUsd: 342.5,
  decision: "allow",
  reason: "within_caps",
  scope: "live",
}
// What the server posted, and the item the browser got back for it.
const text = serializeAuditEvent(DRAFT, new Date("2026-12-06T05:00:00.000Z"))
const item: AuditListItem = { sequenceNumber: 42, consensusTimestamp: null, envelope: parseAuditMessage(text)! }
const mirror = (message: string, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ message: btoa(message), consensus_timestamp: "1796333310.423143295" }), { status }))

describe("receipts", () => {
  it("rebuilds the exact posted text, so the local hash is the hash of the bytes on Hedera", async () => {
    expect(mod.recordText(item.envelope)).toBe(text)
    await mod.saveReceipt(item)
    const [r] = mod.getReceipts("ETH-123")
    expect(r).toEqual({ kind: "approved", seq: 42, hash: await mod.sha256Hex(text) })
    // Kept across a reload.
    vi.resetModules()
    expect((await import("./receipt")).getReceipts("ETH-123")).toEqual([r])
  })

  it("Verify reads the mirror node message and matches it, or says why not", async () => {
    await mod.saveReceipt(item)
    const [r] = mod.getReceipts("ETH-123")
    const ok = mirror(text)
    expect(await mod.verifyReceipt("0.0.11719294", r, ok)).toMatchObject({ ok: true, hash: r.hash })
    expect((ok.mock.calls[0] as unknown[])[0]).toBe("https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11719294/messages/42")
    expect(await mod.verifyReceipt("0.0.11719294", r, mirror(text.replace("342.5", "999")))).toEqual({ ok: false, reason: "mismatch" })
    expect(await mod.verifyReceipt("0.0.11719294", r, mirror("", 404))).toEqual({ ok: false, reason: "not_found" })
    const down = vi.fn(async () => {
      throw new TypeError("network")
    })
    expect(await mod.verifyReceipt("0.0.11719294", r, down)).toEqual({ ok: false, reason: "unreachable" })
  })

  it("files executed rows and ledgers under their intent and session", () => {
    const exec = { ...item, envelope: { ...item.envelope, event: { type: "executed", intentId: "ETH-123", underlying: "ETH", market: "ETH", side: "sell", notionalUsd: 1, orderId: 7, fill: "filled", scope: "testnet" } as AuditEvent } }
    expect(mod.receiptOf(exec)).toEqual({ id: "ETH-123", kind: "executed" })
    const ledger = { ...item, envelope: { ...item.envelope, event: { type: "session_ledger", sessionId: "s1", trailHash: "a".repeat(64), news: 0, markets: 0, tools: 0, maxOrderUsd: 0, driftPct: 2 } as AuditEvent } }
    expect(mod.receiptOf(ledger)).toEqual({ id: "s1", kind: "ledger" })
  })
})
