import { describe, expect, it, vi } from "vitest"
import { serializeAuditEvent, type AuditEvent } from "../../src/lib/audit/audit.ts"
import { fetchTopicMessages } from "./mirror.ts"

const NOW = new Date("2026-12-05T10:00:00.000Z")
const TOPIC = "0.0.1234567"
const event: AuditEvent = {
  type: "drift_alert",
  address: "0x1111111111111111111111111111111111111111",
  underlying: "ETH",
  driftPct: 3.1,
}
const message = Buffer.from(serializeAuditEvent(event, NOW), "utf8").toString("base64")
const msg = (sequence_number: unknown, consensus_timestamp: unknown) => ({ message, sequence_number, consensus_timestamp })
const fetchOf = (messages: unknown[]) =>
  vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ messages })))
const run = (f: ReturnType<typeof fetchOf>) => fetchTopicMessages(TOPIC, { fetch: f as unknown as typeof fetch })

describe("fetchTopicMessages validation", () => {
  it("keeps a message with a positive safe-integer sequence and a well-formed timestamp", async () => {
    const r = await run(fetchOf([msg(5, "1764928800.000000005")]))
    expect(r.map((i) => i.sequenceNumber)).toEqual([5])
  })

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN])("drops sequence_number %s", async (seq) => {
    expect(await run(fetchOf([msg(seq, "1764928800.000000005")]))).toEqual([])
  })

  it.each([undefined, null, 5, "", "1764928800", "1764928800.5", "1764928800.0000000050", "x.000000005", "1764928800.00000000a"])(
    "drops consensus_timestamp %s",
    async (ts) => {
      expect(await run(fetchOf([msg(5, ts)]))).toEqual([])
    },
  )

  it("passes an abort signal to fetch", async () => {
    const f = fetchOf([])
    await run(f)
    expect(f.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
  })
})
