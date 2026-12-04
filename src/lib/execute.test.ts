import { describe, expect, it } from "vitest"
import { DEMO_SIGNER_LABEL, executeBody, readReply, resultWords } from "./execute"
import type { Draft } from "./draft"

const draft: Draft = {
  id: "SOL-1764928800000",
  underlying: "SOL",
  side: "sell",
  size: 0.15,
  market: "SOL",
  notionalUsd: 15.0012,
  driftBefore: 2.91,
  driftAfter: 2.77,
  decision: { kind: "allow", rule: "within_caps" },
  status: "approved",
  createdAt: 1764928800000,
  decidedAt: 1764928900000,
}

describe("execute (browser)", () => {
  it("sends the approved event id and the exact M6-checked args, nothing else", () => {
    expect(executeBody(draft, "demo")).toEqual({
      eventId: "SOL-1764928800000:approved",
      underlying: "SOL",
      market: "SOL",
      side: "sell",
      notionalUsd: 15.0012,
      scope: "demo",
    })
  })

  it("reads fills, resting orders and fixed codes; anything else is internal_error", () => {
    expect(readReply(200, { ok: true, status: "filled", orderId: 123, filledSize: "0.15", avgPrice: "99.9" })).toEqual({
      ok: true,
      status: "filled",
      orderId: 123,
      filledSize: "0.15",
      avgPrice: "99.9",
    })
    expect(readReply(200, { ok: true, status: "resting", orderId: 5 })).toEqual({ ok: true, status: "resting", orderId: 5 })
    expect(readReply(409, { ok: false, error: "duplicate" })).toEqual({ ok: false, error: "duplicate" })
    expect(readReply(409, { ok: false, error: "<script>" })).toEqual({ ok: false, error: "internal_error" })
    expect(readReply(200, "garbage")).toEqual({ ok: false, error: "internal_error" })
  })

  it("keeps a valid audit row and drops an invalid one", () => {
    const event = { type: "executed", intentId: "SOL-1", underlying: "SOL", market: "SOL", side: "sell", notionalUsd: 15, orderId: 123, fill: "filled", scope: "testnet" }
    const base = { ok: true, status: "resting", orderId: 123 }
    const good = readReply(200, { ...base, audit: { sequenceNumber: 9, consensusTimestamp: null, envelope: { v: 1, ts: "2026-12-05T10:00:00.000Z", event } } })
    expect(good).toMatchObject({ audit: { sequenceNumber: 9, envelope: { event } } })
    const bad = readReply(200, { ...base, audit: { sequenceNumber: 9, envelope: { ts: "x", event: { ...event, address: "0x1" } } } })
    expect(bad).not.toHaveProperty("audit")
  })

  it("words every outcome for people", () => {
    expect(resultWords({ ok: true, status: "filled", orderId: 123, filledSize: "0.15", avgPrice: "99.9" }, "SOL")).toBe(
      "Filled 0.15 SOL at 99.9 on testnet, order 123.",
    )
    expect(resultWords({ ok: false, error: "over_day_cap" }, "SOL")).toBe("Refused: over the $2,000 per-day cap.")
    expect(resultWords({ ok: true, status: "error", error: "no_match" }, "SOL")).toMatch(/^Not filled/)
  })

  it("labels the demo signer exactly", () => {
    expect(DEMO_SIGNER_LABEL).toBe(
      "Demo: the box testnet API wallet signs in place of your wallet (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet signature and is not built yet.",
    )
  })
})
