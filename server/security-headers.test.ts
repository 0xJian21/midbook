import { describe, expect, it } from "vitest"
import { SECURITY_HEADERS } from "./security-headers.ts"

const directives = (policy: string) =>
  new Map(policy.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]))

describe("security headers (SA-16)", () => {
  it("keep the enforced CSP to directives that load nothing", () => {
    expect(SECURITY_HEADERS["Content-Security-Policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
  })

  it("ship the script, connect and style allowlists as Report-Only", () => {
    const policy = directives(SECURITY_HEADERS["Content-Security-Policy-Report-Only"])
    expect([...policy.keys()]).toEqual(["script-src", "connect-src", "style-src"])
    expect(policy.get("script-src")).toEqual(["'self'", "https://challenges.cloudflare.com"])
    expect(policy.get("style-src")).toEqual(["'self'", "'unsafe-inline'"])
    expect(policy.get("connect-src")).toEqual(
      expect.arrayContaining([
        "'self'",
        "https://api.hyperliquid.xyz",
        "https://data-api.polymarket.com",
        "https://auth.privy.io",
        "wss://relay.walletconnect.org",
        "https://rpc.walletconnect.org",
      ]),
    )
  })

  it("allow specific hosts only: no catch-all source and no script eval", () => {
    for (const [name, sources] of directives(SECURITY_HEADERS["Content-Security-Policy-Report-Only"])) {
      for (const s of sources) {
        expect(["*", "https:", "http:", "wss:", "ws:", "data:", "blob:", "'unsafe-eval'"], `${name} ${s}`).not.toContain(s)
        if (s.startsWith("'")) continue
        // A scheme and a host with a registrable domain; a wildcard may only stand for one subdomain label.
        expect(s, `${name} ${s}`).toMatch(/^(https|wss):\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/)
      }
    }
  })
})
