import { describe, expect, it, vi } from "vitest"
import type { AuditService } from "./service.ts"
import { handleAudit } from "./vite-plugin.ts"

const service = (over: Partial<AuditService> = {}): AuditService => ({
  list: vi.fn(async () => ({ configured: true, network: "testnet" as const, topicId: "0.0.5", events: [] })),
  post: vi.fn(async () => ({ ok: true as const, topicId: "0.0.5", sequenceNumber: 1, consensusTimestamp: null })),
  ...over,
})

describe("handleAudit", () => {
  it("GET returns the list", async () => {
    const r = await handleAudit(service(), { method: "GET" })
    expect(r.status).toBe(200)
    expect(r.json).toMatchObject({ configured: true, network: "testnet", topicId: "0.0.5" })
  })

  it("GET with offline never calls the service", async () => {
    const s = service()
    const r = await handleAudit(s, { method: "GET" }, { offline: true })
    expect(r).toEqual({ status: 200, json: { configured: false, network: "testnet", topicId: null, events: [] } })
    expect(s.list).not.toHaveBeenCalled()
  })

  it("GET maps a mirror failure to 502", async () => {
    const s = service({ list: async () => Promise.reject(new Error("mirror_http_500")) })
    expect((await handleAudit(s, { method: "GET" })).status).toBe(502)
  })

  it("rejects every non-GET method with 405 and never posts", async () => {
    const s = service()
    for (const method of ["POST", "PUT", "DELETE"]) {
      expect((await handleAudit(s, { method })).status).toBe(405)
    }
    expect(s.post).not.toHaveBeenCalled()
  })
})
