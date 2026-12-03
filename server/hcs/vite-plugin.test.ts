import { describe, expect, it, vi } from "vitest"
import type { AuditService } from "./service.ts"
import { handleAudit } from "./vite-plugin.ts"

const ADDRESS = "0x1111111111111111111111111111111111111111"
const event = { type: "drift_alert", address: ADDRESS, underlying: "ETH", driftPct: 3.1 }

const service = (over: Partial<AuditService> = {}): AuditService => ({
  list: vi.fn(async () => ({ configured: true, network: "testnet" as const, topicId: "0.0.5", events: [] })),
  post: vi.fn(async () => ({ ok: true as const, topicId: "0.0.5", sequenceNumber: 1, consensusTimestamp: null })),
  ...over,
})

describe("handleAudit", () => {
  it("GET returns the list", async () => {
    const r = await handleAudit(service(), { method: "GET", body: "" })
    expect(r.status).toBe(200)
    expect(r.json).toMatchObject({ configured: true, network: "testnet", topicId: "0.0.5" })
  })

  it("GET with offline never calls the service", async () => {
    const s = service()
    const r = await handleAudit(s, { method: "GET", body: "" }, { offline: true })
    expect(r).toEqual({ status: 200, json: { configured: false, network: "testnet", topicId: null, events: [] } })
    expect(s.list).not.toHaveBeenCalled()
  })

  it("GET maps a mirror failure to 502", async () => {
    const s = service({ list: async () => Promise.reject(new Error("mirror_http_500")) })
    expect((await handleAudit(s, { method: "GET", body: "" })).status).toBe(502)
  })

  it("rejects other methods with 405", async () => {
    expect((await handleAudit(service(), { method: "DELETE", body: "" })).status).toBe(405)
  })

  it("POST posts a valid event", async () => {
    const r = await handleAudit(service(), { method: "POST", body: JSON.stringify(event) })
    expect(r.status).toBe(200)
    expect(r.json).toMatchObject({ ok: true, sequenceNumber: 1 })
  })

  it("POST rejects bodies over 2 KB with 413 and does not call the service", async () => {
    const s = service()
    const r = await handleAudit(s, { method: "POST", body: "x".repeat(2049) })
    expect(r.status).toBe(413)
    expect(s.post).not.toHaveBeenCalled()
  })

  it("POST rejects invalid JSON with 400", async () => {
    expect((await handleAudit(service(), { method: "POST", body: "{nope" })).status).toBe(400)
  })

  it("POST returns 503 when not configured, 400 for a bad event, 429 at the cap", async () => {
    const fail = (error: "not_configured" | "invalid_event" | "post_cap_reached") =>
      service({ post: async () => ({ ok: false, error }) })
    const body = JSON.stringify(event)
    expect(await handleAudit(fail("not_configured"), { method: "POST", body })).toEqual({
      status: 503,
      json: { ok: false, error: "not_configured" },
    })
    expect((await handleAudit(fail("invalid_event"), { method: "POST", body })).status).toBe(400)
    expect((await handleAudit(fail("post_cap_reached"), { method: "POST", body })).status).toBe(429)
  })
})
