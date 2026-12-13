import { describe, expect, it } from "vitest"
import type { Connector } from "../../src/lib/connectors.ts"
import { handleConnectors, listConnectors } from "./connectors-route.ts"

// Fake env objects only. Values are sentinels so a leak into the reply is detectable.
const SECRET = "sentinel-secret-value"
const FULL = {
  TELEGRAM_BOT_TOKEN: SECRET,
  OPENROUTER_API_KEY: SECRET,
  MIDBOOK_ETH_RPC_URL: `https://rpc.example/${SECRET}`,
}

const byId = (list: Connector[], id: string) => {
  const c = list.find((x) => x.id === id)
  if (!c) throw new Error(`no connector ${id}`)
  return c
}

describe("listConnectors", () => {
  it("reports an empty env honestly: reads keyless, nothing configured", () => {
    const list = listConnectors({ env: {}, signerConfigured: false })
    expect(byId(list, "hyperliquid")).toMatchObject({ status: "live", capabilities: [{ status: "live" }, { kind: "execute", status: "not_configured" }] })
    expect(byId(list, "uniswap").status).toBe("read_only")
    expect(byId(list, "uniswap").note).toContain("ethereum-rpc.publicnode.com")
    expect(byId(list, "ens").status).toBe("read_only")
    expect(byId(list, "mcp").status).toBe("read_only")
    expect(byId(list, "x402").note).toContain("no settlement")
    expect(byId(list, "telegram").status).toBe("not_configured")
    expect(byId(list, "openrouter")).toMatchObject({ status: "not_configured" })
    expect(byId(list, "openrouter").note).toContain("rule-based")
  })

  it("reports configured connectors from env presence", () => {
    const list = listConnectors({ env: FULL, signerConfigured: true })
    expect(byId(list, "hyperliquid").capabilities[1]).toEqual({ kind: "execute", label: "Execute testnet", status: "testnet" })
    expect(byId(list, "telegram").status).toBe("configured")
    expect(byId(list, "telegram").note).toContain("cannot tell whether it is running")
    expect(byId(list, "openrouter").status).toBe("configured")
    expect(byId(list, "uniswap").note).toContain("server's own RPC")
  })

  it("treats blank values as unset", () => {
    const list = listConnectors({ env: { TELEGRAM_BOT_TOKEN: "  ", OPENROUTER_API_KEY: "" }, signerConfigured: false })
    expect(byId(list, "telegram").status).toBe("not_configured")
    expect(byId(list, "openrouter").status).toBe("not_configured")
  })

  it("lists Polymarket as read-only preview and News as read-only and live", () => {
    const list = listConnectors({ env: {}, signerConfigured: false })
    expect(byId(list, "polymarket").status).toBe("read_only")
    expect(byId(list, "polymarket").note).toMatch(/^Suggestions only, no execution\./)
    expect(byId(list, "news").status).toBe("read_only")
    expect(byId(list, "news").capabilities).toEqual([{ kind: "read", label: "Read RSS", status: "live" }])
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length)
  })
})

describe("handleConnectors", () => {
  it("answers GET with the list and never any env value", () => {
    const r = handleConnectors({ method: "GET" }, { env: FULL, signerConfigured: true, offline: false })
    expect(r.status).toBe(200)
    expect(r.json).toMatchObject({ offline: false })
    expect(JSON.stringify(r.json)).not.toContain(SECRET)
    expect(JSON.stringify(r.json)).not.toContain("rpc.example")
  })

  it("passes the offline flag through", () => {
    const r = handleConnectors({ method: "GET" }, { env: {}, signerConfigured: false, offline: true })
    expect(r.json).toMatchObject({ offline: true })
  })

  it("refuses other methods", () => {
    const r = handleConnectors({ method: "POST" }, { env: {}, signerConfigured: false, offline: false })
    expect(r).toEqual({ status: 405, json: { ok: false, error: "method_not_allowed" } })
  })
})
